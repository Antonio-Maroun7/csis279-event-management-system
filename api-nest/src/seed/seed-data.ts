/**
 * The demo catalog of `npm run seed`: categories, venues and events.
 * NO users: the seed only reads the existing accounts to choose organizers
 * and attendees.
 *
 * Dates are relative to the moment the seed runs (`daysFromNow` + a local
 * time), because the database refuses an event that starts in the past.
 * Two events never use the same venue on the same day (EXCLUDE constraint).
 */

/** A category to create when no category has this name (case ignored). */
export interface SeedCategory {
  name: string;
  description: string;
  /** false: created hidden, to show the "hidden category" feature */
  isActive: boolean;
}

/** A venue to create when no venue has this name in this city (case ignored). */
export interface SeedVenue {
  name: string;
  address: string;
  city: string;
  maxCapacity: number;
}

/** An event to create when its organizer has no event with this title. */
export interface SeedEvent {
  title: string;
  description: string;
  /** a category name of SEED_CATEGORIES (or one that already exists) */
  category: string;
  /** the venue, by name and city */
  venue: { name: string; city: string };
  /** the day, counted from today (Beirut time) */
  daysFromNow?: number;
  /** instead of a day: starts this many hours from now (the "starting soon" event) */
  hoursFromNow?: number;
  /** local start time "HH:MM" (Beirut, UTC+2) when daysFromNow is used */
  start?: string;
  /** length in hours */
  hours: number;
  capacity: number;
  price: number;
  /** cancelled: inserted as published, then cancelled (a legal status move) */
  status: 'published' | 'draft' | 'cancelled';
  /** with --with-registrations: fill it to its capacity (sold out) */
  fill?: boolean;
  /** with --with-registrations: check in some of its tickets */
  checkIns?: number;
}

/** The time zone offset of the local times below (Lebanon, winter time). */
export const LOCAL_OFFSET = '+02:00';

/** The demo categories (one hidden on purpose). */
export const SEED_CATEGORIES: SeedCategory[] = [
  {
    name: 'Technology',
    description: 'Talks, meetups and hackathons about software and AI.',
    isActive: true,
  },
  {
    name: 'Music',
    description: 'Concerts, open mics and acoustic nights.',
    isActive: true,
  },
  {
    name: 'Sports',
    description: 'Tournaments, runs and friendly matches.',
    isActive: true,
  },
  {
    name: 'Workshop',
    description: 'Hands-on sessions in small groups.',
    isActive: true,
  },
  {
    name: 'Community',
    description: 'Volunteering, clean-ups and neighbourhood gatherings.',
    isActive: true,
  },
  {
    name: 'Art & Culture',
    description: 'Exhibitions, theatre, cinema and heritage tours.',
    isActive: true,
  },
  {
    name: 'Business',
    description: 'Startups, entrepreneurship and networking.',
    isActive: true,
  },
  {
    name: 'Health',
    description: 'Wellness, first aid and healthy living.',
    isActive: true,
  },
  {
    name: 'Retro Gaming',
    description:
      'Hidden on purpose: shows that a hidden category cannot be chosen for new events.',
    isActive: false,
  },
];

/** The demo venues, in several Lebanese cities (40 to 800 seats). */
export const SEED_VENUES: SeedVenue[] = [
  {
    name: 'Innovation Hall',
    address: 'University of Balamand, Block A',
    city: 'Koura',
    maxCapacity: 300,
  },
  {
    name: 'Sports Center',
    address: 'University of Balamand, Sports Complex',
    city: 'Koura',
    maxCapacity: 500,
  },
  {
    name: 'Balamand Campus Theatre',
    address: 'University of Balamand, Main Campus',
    city: 'Koura',
    maxCapacity: 350,
  },
  {
    name: 'Main Auditorium',
    address: 'Downtown, Al Tall Square',
    city: 'Tripoli',
    maxCapacity: 180,
  },
  {
    name: 'Harbor Conference Center',
    address: 'Beirut Waterfront',
    city: 'Beirut',
    maxCapacity: 250,
  },
  {
    name: 'Open Air Theatre',
    address: 'Old Port Road',
    city: 'Byblos',
    maxCapacity: 400,
  },
  {
    name: 'Old Souk Studio',
    address: 'Byblos Old Souk',
    city: 'Byblos',
    maxCapacity: 40,
  },
  {
    name: 'Seaside Pavilion',
    address: 'Batroun Coastal Road',
    city: 'Batroun',
    maxCapacity: 120,
  },
  {
    name: 'Cultural Hall',
    address: 'Boulevard Street',
    city: 'Zahle',
    maxCapacity: 800,
  },
];

const KOURA = (name: string) => ({ name, city: 'Koura' });

/**
 * The demo events: mostly published, a few drafts, two cancelled, one with
 * 3 seats (sold out with --with-registrations), one starting within 24 hours.
 */
export const SEED_EVENTS: SeedEvent[] = [
  {
    title: 'AI & The Future of Software',
    description:
      'A practical conference exploring AI-assisted development, modern software architecture and the future of engineering teams.',
    category: 'Technology',
    venue: KOURA('Innovation Hall'),
    daysFromNow: 5,
    start: '10:00',
    hours: 3,
    capacity: 100,
    price: 10,
    status: 'published',
  },
  {
    title: 'Coffee & Code: Morning Meetup',
    description:
      'Starts in less than a day: a quick meetup to show the 24-hour reminder notification.',
    category: 'Technology',
    venue: { name: 'Old Souk Studio', city: 'Byblos' },
    hoursFromNow: 20,
    hours: 2,
    capacity: 30,
    price: 0,
    status: 'published',
    checkIns: 2,
  },
  {
    title: 'Startup Pitch Night (3 seats)',
    description:
      'A tiny pitch night with only three seats, to show "sold out" and the organizer\'s sold-out notification.',
    category: 'Business',
    venue: { name: 'Seaside Pavilion', city: 'Batroun' },
    daysFromNow: 3,
    start: '19:00',
    hours: 2,
    capacity: 3,
    price: 0,
    status: 'published',
    fill: true,
  },
  {
    title: 'University Futsal Tournament',
    description:
      'Teams of five compete in a one-day futsal tournament. Spectators welcome.',
    category: 'Sports',
    venue: KOURA('Sports Center'),
    daysFromNow: 8,
    start: '09:00',
    hours: 8,
    capacity: 200,
    price: 0,
    status: 'published',
  },
  {
    title: 'Modern Web Development Bootcamp',
    description:
      'Two intensive sessions on React, GraphQL and NestJS, with a mini project at the end.',
    category: 'Workshop',
    venue: KOURA('Innovation Hall'),
    daysFromNow: 12,
    start: '14:00',
    hours: 4,
    capacity: 60,
    price: 25,
    status: 'published',
  },
  {
    title: 'Community Clean-Up Day',
    description:
      'Join volunteers to clean the coast and plant trees. Gloves and bags provided.',
    category: 'Community',
    venue: { name: 'Seaside Pavilion', city: 'Batroun' },
    daysFromNow: 10,
    start: '08:30',
    hours: 4,
    capacity: 120,
    price: 0,
    status: 'published',
  },
  {
    title: 'Acoustic Night by the Sea',
    description: 'Student bands play unplugged under the stars.',
    category: 'Music',
    venue: { name: 'Open Air Theatre', city: 'Byblos' },
    daysFromNow: 14,
    start: '20:00',
    hours: 3,
    capacity: 300,
    price: 15,
    status: 'published',
  },
  {
    title: 'Zahle Wine & Heritage Festival',
    description:
      'Local producers, traditional music and guided tours of the old town.',
    category: 'Art & Culture',
    venue: { name: 'Cultural Hall', city: 'Zahle' },
    daysFromNow: 21,
    start: '17:00',
    hours: 5,
    capacity: 700,
    price: 20,
    status: 'published',
  },
  {
    title: 'First Aid Basics',
    description:
      'Learn CPR and basic first aid with the Red Cross. Certificate of attendance.',
    category: 'Health',
    venue: { name: 'Main Auditorium', city: 'Tripoli' },
    daysFromNow: 9,
    start: '10:00',
    hours: 3,
    capacity: 80,
    price: 5,
    status: 'published',
  },
  {
    title: 'Entrepreneurship Panel: Building in Lebanon',
    description:
      'Founders share what it takes to launch and grow a company at home.',
    category: 'Business',
    venue: { name: 'Harbor Conference Center', city: 'Beirut' },
    daysFromNow: 16,
    start: '18:00',
    hours: 2,
    capacity: 200,
    price: 0,
    status: 'published',
  },
  {
    title: 'Theatre Evening: Student Plays',
    description: 'Three short plays written and performed by students.',
    category: 'Art & Culture',
    venue: KOURA('Balamand Campus Theatre'),
    daysFromNow: 18,
    start: '19:30',
    hours: 2,
    capacity: 300,
    price: 8,
    status: 'published',
  },
  {
    title: 'Cybersecurity Capture the Flag',
    description:
      'Teams of three solve security challenges. Laptops required, pizza included.',
    category: 'Technology',
    venue: KOURA('Innovation Hall'),
    daysFromNow: 26,
    start: '09:00',
    hours: 9,
    capacity: 120,
    price: 0,
    status: 'published',
  },
  {
    title: 'Yoga at Sunrise',
    description: 'A calm outdoor yoga session for every level.',
    category: 'Health',
    venue: { name: 'Seaside Pavilion', city: 'Batroun' },
    daysFromNow: 30,
    start: '06:30',
    hours: 1.5,
    capacity: 50,
    price: 0,
    status: 'published',
  },
  {
    title: 'Basketball 3x3 Cup',
    description: 'Fast three-on-three games, finals in the evening.',
    category: 'Sports',
    venue: KOURA('Sports Center'),
    daysFromNow: 35,
    start: '15:00',
    hours: 5,
    capacity: 250,
    price: 5,
    status: 'published',
  },
  {
    title: 'Photography Walk in the Old Souk',
    description:
      'A guided walk with a professional photographer, followed by a review of your shots.',
    category: 'Workshop',
    venue: { name: 'Old Souk Studio', city: 'Byblos' },
    daysFromNow: 40,
    start: '16:00',
    hours: 3,
    capacity: 25,
    price: 12,
    status: 'published',
  },
  {
    title: 'Winter Jazz Concert',
    description: 'A night of jazz standards with the university big band.',
    category: 'Music',
    venue: { name: 'Main Auditorium', city: 'Tripoli' },
    daysFromNow: 45,
    start: '20:00',
    hours: 2,
    capacity: 180,
    price: 18,
    status: 'published',
  },
  {
    title: 'Hackathon: Apps for the Community',
    description:
      'Draft: 24 hours to build an app for a local NGO. Being finalized.',
    category: 'Technology',
    venue: KOURA('Innovation Hall'),
    daysFromNow: 50,
    start: '09:00',
    hours: 10,
    capacity: 150,
    price: 0,
    status: 'draft',
  },
  {
    title: 'Public Speaking Masterclass',
    description: 'Draft: practise speaking in front of an audience.',
    category: 'Workshop',
    venue: { name: 'Harbor Conference Center', city: 'Beirut' },
    daysFromNow: 33,
    start: '14:00',
    hours: 3,
    capacity: 40,
    price: 30,
    status: 'draft',
  },
  {
    title: 'Charity Run for Education',
    description: 'Draft: a 5 km run, every ticket funds school supplies.',
    category: 'Community',
    venue: KOURA('Sports Center'),
    daysFromNow: 55,
    start: '07:30',
    hours: 3,
    capacity: 400,
    price: 10,
    status: 'draft',
  },
  {
    title: 'Mental Health Awareness Talk',
    description: "Draft: a psychologist answers students' questions.",
    category: 'Health',
    venue: KOURA('Balamand Campus Theatre'),
    daysFromNow: 60,
    start: '12:00',
    hours: 2,
    capacity: 200,
    price: 0,
    status: 'draft',
  },
  {
    title: 'Outdoor Cinema Night',
    description:
      'Cancelled because of the weather forecast: shows a cancelled event.',
    category: 'Art & Culture',
    venue: { name: 'Open Air Theatre', city: 'Byblos' },
    daysFromNow: 7,
    start: '20:30',
    hours: 3,
    capacity: 350,
    price: 5,
    status: 'cancelled',
  },
  {
    title: 'Investor Breakfast',
    description: 'Cancelled by the organizer: shows a cancelled event.',
    category: 'Business',
    venue: { name: 'Cultural Hall', city: 'Zahle' },
    daysFromNow: 13,
    start: '08:00',
    hours: 2,
    capacity: 100,
    price: 0,
    status: 'cancelled',
  },
];
