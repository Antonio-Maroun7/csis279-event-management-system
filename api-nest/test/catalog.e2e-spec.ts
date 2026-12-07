import { inDays, startTestApp, TestApp, USERS } from './helpers/test-app.js';

describe('categories and venues (admin CRUD, database rules)', () => {
  let test: TestApp;
  let admin: string;
  let organizer: string;
  beforeAll(async () => {
    test = await startTestApp();
    admin = await test.tokenFor(USERS.admin);
    organizer = await test.tokenFor(USERS.organizer);
  });
  afterAll(() => test.close());

  it('category: create, rename, hide, delete; a duplicate name (any case) → CONFLICT', async () => {
    const created = await test.gql<{
      createCategory: { id: number; name: string };
    }>(
      `mutation($i: CategoryInput!) { createCategory(input: $i) { id name } }`,
      { i: { name: '  Robotics  ', description: 'Robots' } },
      admin,
    );
    // the database trims the name (trigger)
    expect(created.data!.createCategory.name).toBe('Robotics');
    const id = created.data!.createCategory.id;

    const dup = await test.gql(
      `mutation($i: CategoryInput!) { createCategory(input: $i) { id } }`,
      { i: { name: 'ROBOTICS' } },
      admin,
    );
    expect(dup.error).toEqual({
      code: 'CONFLICT',
      message: 'A category named "ROBOTICS" already exists',
    });

    const hidden = await test.gql(
      `mutation($id: Int!, $i: CategoryInput!) { updateCategory(id: $id, input: $i) { isActive } }`,
      { id, i: { name: 'Robotics', isActive: false } },
      admin,
    );
    expect(hidden.data).toEqual({ updateCategory: { isActive: false } });

    const del = await test.gql(
      `mutation($id: Int!) { deleteCategory(id: $id) }`,
      { id },
      admin,
    );
    expect(del.data).toEqual({ deleteCategory: true });
  });

  it('only users with categories:create may create a category (FORBIDDEN otherwise)', async () => {
    const res = await test.gql(
      `mutation($i: CategoryInput!) { createCategory(input: $i) { id } }`,
      { i: { name: 'Nope' } },
      organizer,
    );
    expect(res.error?.code).toBe('FORBIDDEN');
  });

  it('venue: create, edit, delete; deleting a venue or category still used → CONFLICT', async () => {
    const venue = await test.gql<{ createVenue: { id: number } }>(
      `mutation($i: VenueInput!) { createVenue(input: $i) { id } }`,
      {
        i: {
          name: 'Catalog Hall',
          address: 'Street 1',
          city: 'Testville',
          maxCapacity: 50,
        },
      },
      admin,
    );
    const venueId = venue.data!.createVenue.id;
    const edited = await test.gql(
      `mutation($id: Int!, $i: VenueInput!) { updateVenue(id: $id, input: $i) { maxCapacity } }`,
      {
        id: venueId,
        i: {
          name: 'Catalog Hall',
          address: 'Street 1',
          city: 'Testville',
          maxCapacity: 60,
        },
      },
      admin,
    );
    expect(edited.data).toEqual({ updateVenue: { maxCapacity: 60 } });

    const category = await test.gql<{ createCategory: { id: number } }>(
      `mutation($i: CategoryInput!) { createCategory(input: $i) { id } }`,
      { i: { name: 'Catalog Category' } },
      admin,
    );
    const categoryId = category.data!.createCategory.id;

    // an event now uses both
    const event = await test.gql(
      `mutation($i: CreateEventInput!) { createEvent(input: $i) { id } }`,
      {
        i: {
          title: 'Uses the catalog',
          categoryId,
          venueId,
          capacity: 10,
          price: 0,
          startTime: inDays(40),
          endTime: inDays(40, 12),
        },
      },
      organizer,
    );
    expect(event.error).toBeNull();

    const delVenue = await test.gql(
      `mutation($id: Int!) { deleteVenue(id: $id) }`,
      { id: venueId },
      admin,
    );
    expect(delVenue.error).toEqual({
      code: 'CONFLICT',
      message: 'This venue is used by events and cannot be deleted',
    });
    const delCategory = await test.gql(
      `mutation($id: Int!) { deleteCategory(id: $id) }`,
      { id: categoryId },
      admin,
    );
    expect(delCategory.error?.code).toBe('CONFLICT');
    expect(delCategory.error?.message).toContain('used by events');

    // lowering the capacity below an event's capacity is refused by the database
    const lower = await test.gql(
      `mutation($id: Int!, $i: VenueInput!) { updateVenue(id: $id, input: $i) { id } }`,
      {
        id: venueId,
        i: {
          name: 'Catalog Hall',
          address: 'Street 1',
          city: 'Testville',
          maxCapacity: 5,
        },
      },
      admin,
    );
    expect(lower.error?.code).toBe('BAD_REQUEST');
    expect(lower.error?.message).toContain(
      'Max capacity cannot be lower than 10',
    );
  });
});
