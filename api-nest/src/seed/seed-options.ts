/** What `npm run seed -- <options>` asked for. */
export interface SeedOptions {
  /** --dry-run: print what would be created, change nothing */
  dryRun: boolean;
  /** --with-registrations: also register existing attendees to the seeded events */
  withRegistrations: boolean;
  /** --organizer=<email> (or SEED_ORGANIZER_EMAIL): who owns the seeded events */
  organizerEmail: string | null;
}

/** An existing account, as the seed sees it (never written). */
export interface SeedUser {
  id: number;
  email: string;
  /** user_permission_codes(id): what the user may do */
  permissions: string[];
  /** has the admin role */
  isAdmin: boolean;
}

/** The seed refuses to go on (bad option, no possible organizer...). */
export class SeedError extends Error {
  /**
   * Creates the SeedError; Nest provides the dependencies.
   * @param message what to tell the person who ran the seed
   */
  constructor(message: string) {
    super(message);
    this.name = 'SeedError';
  }
}

/**
 * Reads the command-line options.
 * @param argv the arguments after the script name, e.g. ["--dry-run", "--organizer=a@b.com"]
 * @param env the environment (SEED_ORGANIZER_EMAIL is used when --organizer is absent)
 * @returns the options
 * @throws SeedError on an unknown option (a typo must not seed the wrong way)
 */
export const parseSeedOptions = (
  argv: string[],
  env: Record<string, string | undefined> = {},
): SeedOptions => {
  const options: SeedOptions = {
    dryRun: false,
    withRegistrations: false,
    organizerEmail: env.SEED_ORGANIZER_EMAIL?.trim() || null,
  };
  for (const arg of argv) {
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--with-registrations') options.withRegistrations = true;
    else if (arg.startsWith('--organizer=')) {
      options.organizerEmail = arg.slice('--organizer='.length).trim() || null;
    } else {
      throw new SeedError(
        `Unknown option "${arg}". Use --dry-run, --with-registrations, --organizer=<email>`,
      );
    }
  }
  return options;
};

/**
 * Chooses who organizes the seeded events, without ever creating a user:
 * 1. the email of --organizer / SEED_ORGANIZER_EMAIL: must exist and have events:create;
 * 2. otherwise every user who has events:create but is not an admin (the
 *    events are spread over them, in id order);
 * 3. otherwise the first admin;
 * 4. otherwise nobody: stop.
 * @param users every account with its permissions (read from the database)
 * @param email the requested organizer, or null
 * @returns the organizers, in the order the events are given to them
 * @throws SeedError with a message that says what to do
 */
export const chooseOrganizers = (
  users: SeedUser[],
  email: string | null,
): SeedUser[] => {
  if (email) {
    const user = users.find(
      (candidate) => candidate.email.toLowerCase() === email.toLowerCase(),
    );
    if (!user) {
      throw new SeedError(
        `No account with the email ${email} (the seed never creates users)`,
      );
    }
    if (!user.permissions.includes('events:create')) {
      throw new SeedError(
        `${email} cannot create events (permission events:create): choose an organizer`,
      );
    }
    return [user];
  }

  const byId = [...users].sort((a, b) => a.id - b.id);
  const organizers = byId.filter(
    (user) => user.permissions.includes('events:create') && !user.isAdmin,
  );
  if (organizers.length > 0) return organizers;

  const admin = byId.find((user) => user.isAdmin);
  if (admin) return [admin];

  throw new SeedError(
    'Create an organizer account first (the seed never creates users)',
  );
};

/**
 * The attendees the optional registrations use: users who may register
 * (registrations:create) and are not admins.
 * @param users every account with its permissions
 * @returns the attendees, in id order
 */
export const chooseAttendees = (users: SeedUser[]): SeedUser[] =>
  [...users]
    .sort((a, b) => a.id - b.id)
    .filter(
      (user) =>
        user.permissions.includes('registrations:create') && !user.isAdmin,
    );
