import { boolean, doublePrecision, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { Layout } from "../layout";

export const directionEnum = pgEnum("trip_direction", ["to_uni", "to_home"]);
export const tripStatusEnum = pgEnum("trip_status", ["open", "closed"]);
export const genderEnum = pgEnum("gender", ["male", "female"]);
/** What kind of client an organisation is: decides wording and default booking rules (see lib/orgTypes.ts). */
export const orgTypeEnum = pgEnum("org_type", ["transport", "institution", "tour", "company"]);
export const adminRoleEnum = pgEnum("admin_role", ["super", "admin"]);
/** "separate": males and females never side by side. "none": anyone anywhere (families, tours). */
export const genderRuleEnum = pgEnum("gender_rule", ["separate", "none"]);

const createdAt = timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/** A client of the platform: a van operator, a university, a tour company... Everything else belongs to one. */
export const organizations = pgTable("organizations", {
  id: serial("id").primaryKey(),
  /** Public page: /o/<slug> */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  type: orgTypeEnum("type").notNull(),
  city: text("city"),
  /** Digits with country code, shown to passengers as the contact number. */
  phone: text("phone"),
  /** Switched off by the super admin: no sign-in for its admins and no new bookings. */
  active: boolean("active").default(true).notNull(),
  createdAt,
});

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** super: runs the platform and every organisation. admin: runs one organisation. */
  role: adminRoleEnum("role").default("admin").notNull(),
  orgId: integer("org_id").references(() => organizations.id, { onDelete: "cascade" }),
  /** Sessions started before this are no longer valid (set on sign-out and password change). */
  sessionsValidAfter: timestamp("sessions_valid_after", { withTimezone: true }),
  createdAt,
});

/** Registered riders of an institution or company (students, staff), imported from CSV/Excel or added by hand. */
export const riders = pgTable(
  "riders",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Digits with country code; optional now that members sign in with Google (their email). */
    phone: text("phone"),
    /** Lower-case email the member signs in with (Google); how Hamsafar recognises them. */
    email: text("email"),
    /** The bus or van they're assigned to. */
    busId: integer("bus_id").references(() => buses.id, { onDelete: "set null" }),
    gender: genderEnum("gender").notNull(),
    /** Roll number / employee ID. When set, the rider must give it with their phone to book. */
    refNo: text("ref_no"),
    /** Class, department or programme, free text. */
    groupName: text("group_name"),
    /** Usual stop, for the admin's reference. */
    stop: text("stop"),
    active: boolean("active").default(true).notNull(),
    createdAt,
  },
  (t) => [
    uniqueIndex("riders_org_phone_uq").on(t.orgId, t.phone),
    uniqueIndex("riders_org_email_uq").on(t.orgId, t.email),
    index("riders_org_idx").on(t.orgId),
    index("riders_email_idx").on(t.email),
  ],
);

/** A stop on a bus's route, with the morning pickup time there ("HH:MM", optional). */
export type BusStop = { name: string; time: string | null };

/** An organisation's bus or van ("Bus 4", "LEB-1234"): its driver, stops and times. Members are assigned to one. */
export const buses = pgTable(
  "buses",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    driverName: text("driver_name"),
    driverPhone: text("driver_phone"),
    /** Lower-case email the driver signs in with (Google) to see who's coming. */
    driverEmail: text("driver_email"),
    /** Local "HH:MM": leaves the first stop in the morning / leaves the campus or office in the evening. */
    morningTime: text("morning_time"),
    eveningTime: text("evening_time"),
    stops: jsonb("stops").$type<BusStop[]>().default([]).notNull(),
    notes: text("notes"),
    createdAt,
  },
  (t) => [uniqueIndex("buses_org_name_uq").on(t.orgId, t.name), index("buses_driver_email_idx").on(t.driverEmail)],
);

/** A member's answer for a day: coming or not (no row = coming). */
export const busAttendance = pgTable(
  "bus_attendance",
  {
    riderId: integer("rider_id").notNull().references(() => riders.id, { onDelete: "cascade" }),
    /** "YYYY-MM-DD" */
    date: text("date").notNull(),
    coming: boolean("coming").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.riderId, t.date] })],
);

/** Saved seating plans (a Hiace, a Coaster...) that trips copy their layout from. */
export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  layout: jsonb("layout").$type<Layout>().notNull(),
  createdAt,
});

export const trips = pgTable(
  "trips",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    /** Random id used in the public link: /t/<slug> */
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    direction: directionEnum("direction").notNull(),
    /** Local date, "YYYY-MM-DD" */
    date: text("date").notNull(),
    /** Last day of a multi-day trip (tours), "YYYY-MM-DD"; null for same-day trips. */
    endDate: text("end_date"),
    /** Local "HH:MM" the van leaves (from the university on trips home); optional. */
    departTime: text("depart_time"),
    vehicleName: text("vehicle_name").notNull(),
    /** The trip's own copy of the seating plan, so editing a saved vehicle never moves booked seats. */
    layout: jsonb("layout").$type<Layout>().notNull(),
    /** Fare per seat in whole rupees; a seat can override it in the layout. Null = no fare shown. */
    fare: integer("fare"),
    /** Secret for the driver's view: /d/<driverToken> */
    driverToken: text("driver_token").notNull().unique(),
    status: tripStatusEnum("status").default("open").notNull(),
    /** Local "YYYY-MM-DDTHH:MM" after which booking stops; null = until the admin closes it. */
    closesAt: text("closes_at"),
    notes: text("notes"),
    genderRule: genderRuleEnum("gender_rule").default("separate").notNull(),
    /** Seats one person may book at once (a family on a tour). More than 1 only with genderRule "none". */
    maxSeats: integer("max_seats").default(1).notNull(),
    /** Only the organisation's registered riders can book (institutions, companies). */
    membersOnly: boolean("members_only").default(false).notNull(),
    createdAt,
  },
  (t) => [index("trips_date_idx").on(t.date), index("trips_org_idx").on(t.orgId)],
);

export const stops = pgTable(
  "stops",
  {
    id: serial("id").primaryKey(),
    tripId: integer("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Local "HH:MM": pickup time going to university, drop-off time going home. */
    time: text("time").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [index("stops_trip_idx").on(t.tripId)],
);

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    tripId: integer("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
    stopId: integer("stop_id").notNull().references(() => stops.id, { onDelete: "restrict" }),
    seatId: text("seat_id").notNull(),
    name: text("name").notNull(),
    /** Digits with country code, e.g. 923001234567 */
    phone: text("phone").notNull(),
    /** Null on trips without a seating rule, where gender isn't asked. */
    gender: genderEnum("gender"),
    /** The registered rider who booked (institutions, companies). */
    riderId: integer("rider_id").references(() => riders.id, { onDelete: "set null" }),
    /** Short code the passenger uses to look up or cancel their booking; shared by seats booked together. */
    code: text("code").notNull(),
    /** Fare for this seat when it was booked, so later fare changes don't alter what the passenger was told. */
    fare: integer("fare"),
    boarded: boolean("boarded").default(false).notNull(),
    paid: boolean("paid").default(false).notNull(),
    createdAt,
  },
  (t) => [uniqueIndex("bookings_trip_seat_uq").on(t.tripId, t.seatId), index("bookings_trip_phone_idx").on(t.tripId, t.phone)],
);

export type Organization = typeof organizations.$inferSelect;
export type Rider = typeof riders.$inferSelect;
export type Trip = typeof trips.$inferSelect;
export type Stop = typeof stops.$inferSelect;
export type Bus = typeof buses.$inferSelect;
export type Booking = typeof bookings.$inferSelect;

/* ---------- Carpool ---------- */

export const rideScheduleEnum = pgEnum("ride_schedule", ["once", "daily", "weekly"]);
/** "pending": saved, but waits until the driver's ID is approved (then it goes live by itself). */
export const rideStatusEnum = pgEnum("ride_status", ["active", "paused", "cancelled", "pending"]);
/** "city": within the Islamabad area. "intercity": between cities anywhere in Pakistan. */
/**
 * People who signed in with Google (riders and drivers; admins sign in separately). Their WhatsApp number
 * is checked once and kept here; their ID check is linked through that number.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  /** Google's id for the person ("sub"): stays the same even if they change their email. */
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  picture: text("picture"),
  /** Verified WhatsApp number, "923001234567". One account per number. */
  phone: text("phone").unique(),
  /** Set by an admin to stop someone using Hamsafar. */
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
  blockReason: text("block_reason"),
  blockedBy: integer("blocked_by").references(() => admins.id, { onDelete: "set null" }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt,
});

export const rideKindEnum = pgEnum("ride_kind", ["city", "intercity"]);
/** Who may ride: anyone, or only women / only men (e.g. a female driver taking female passengers). */
export const rideRidersEnum = pgEnum("ride_riders", ["anyone", "female", "male"]);

/** A carpool ride offered by a driver, without an account. The driver manages it through /r/manage/<manageToken>. */
export const rides = pgTable(
  "rides",
  {
    id: serial("id").primaryKey(),
    /** Public link: /r/<slug> */
    slug: text("slug").notNull().unique(),
    kind: rideKindEnum("kind").default("city").notNull(),
    /** Secret for the driver's page. */
    manageToken: text("manage_token").notNull().unique(),
    /** The signed-in driver who offered it (rides from before accounts have none). */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    driverName: text("driver_name").notNull(),
    /** Digits with country code. Shown to riders once they have booked. */
    driverPhone: text("driver_phone").notNull(),
    driverGender: genderEnum("driver_gender").notNull(),
    /** "Suzuki Cultus, white" */
    car: text("car").notNull(),
    plate: text("plate"),
    seats: integer("seats").notNull(),
    /** Per seat for the whole route, whole rupees; null = free / to be agreed. Riders pay their part (lib/fare.ts). */
    fare: integer("fare"),
    /** The driver's car's fuel average, km a litre (for the fare suggestion and cap). */
    kmPerLitre: integer("km_per_litre").default(12).notNull(),
    /** Road distance from each stop to the next, km (lib/routing.ts); null on rides from before. */
    legKm: jsonb("leg_km").$type<number[]>(),
    /** The route along the roads, encoded polyline; null when it couldn't be worked out. */
    routeLine: text("route_line"),
    riders: rideRidersEnum("riders").default("anyone").notNull(),
    /** Local "HH:MM" leaving the first point. */
    departTime: text("depart_time").notNull(),
    schedule: rideScheduleEnum("schedule").notNull(),
    /** First (or only) day, "YYYY-MM-DD". */
    date: text("date").notNull(),
    /** Weekdays for "weekly": 0 = Sunday ... 6 = Saturday. */
    days: jsonb("days").$type<number[]>().default([]).notNull(),
    /** Last day for daily / weekly rides; null = no end. */
    until: text("until"),
    notes: text("notes"),
    status: rideStatusEnum("status").default("active").notNull(),
    createdAt,
  },
  (t) => [index("rides_status_idx").on(t.status)],
);

/** The route: start, stops in between, end (in order). */
export const ridePoints = pgTable(
  "ride_points",
  {
    id: serial("id").primaryKey(),
    rideId: integer("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    name: text("name").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    /** Key from lib/places.ts when picked from the list. */
    placeKey: text("place_key"),
  },
  (t) => [index("ride_points_ride_idx").on(t.rideId)],
);

export const rideBookings = pgTable(
  "ride_bookings",
  {
    id: serial("id").primaryKey(),
    rideId: integer("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    /** The day of travel, "YYYY-MM-DD". */
    date: text("date").notNull(),
    /** The signed-in rider (bookings from before accounts have none). */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    gender: genderEnum("gender").notNull(),
    seats: integer("seats").default(1).notNull(),
    pickupIdx: integer("pickup_idx").notNull(),
    dropIdx: integer("drop_idx").notNull(),
    /** Fare per seat when booked (rupees; null = free / to agree): later fare changes don't apply to it. */
    fare: integer("fare"),
    code: text("code").notNull(),
    /** When the rider typed the driver's ride code in the car (the right driver), or null. */
    boardedAt: timestamp("boarded_at", { withTimezone: true }),
    /** Wrong ride codes typed; the check stops after a few. */
    boardTries: integer("board_tries").default(0).notNull(),
    /** The driver marked the rider as not at the pickup (so the trip could go on), or null. */
    noShowAt: timestamp("no_show_at", { withTimezone: true }),
    /** Chat: the last message each side has seen (message ids), for unread badges. */
    riderReadId: integer("rider_read_id").default(0).notNull(),
    driverReadId: integer("driver_read_id").default(0).notNull(),
    /** Chat: who closed (blocked) this conversation, or null while it's open. */
    chatClosedBy: text("chat_closed_by").$type<"driver" | "rider">(),
    createdAt,
  },
  (t) => [uniqueIndex("ride_bookings_ride_date_phone_uq").on(t.rideId, t.date, t.phone), index("ride_bookings_ride_date_idx").on(t.rideId, t.date)],
);

/**
 * A ride's trip on one day: the last stop the driver has left. The driver can only leave a stop once every
 * rider getting on there (or before) has entered the ride code, or was marked not there.
 */
export const rideTrips = pgTable(
  "ride_trips",
  {
    id: serial("id").primaryKey(),
    rideId: integer("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    leftIdx: integer("left_idx").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("ride_trips_ride_date_uq").on(t.rideId, t.date)],
);

/** Live positions people chose to share. Rows older than a few minutes are ignored. */
export const livePositions = pgTable(
  "live_positions",
  {
    /** Random id kept by the browser that shares. */
    id: text("id").primaryKey(),
    role: text("role").$type<"driver" | "rider">().notNull(),
    /** Short label: driver's first name, or empty for riders. */
    label: text("label"),
    rideId: integer("ride_id").references(() => rides.id, { onDelete: "cascade" }),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("live_positions_updated_idx").on(t.updatedAt)],
);

/**
 * A rider's rating of a driver after travelling with them. Drivers have no account, so ratings belong to the
 * driver's phone number and follow them across all their rides. One review per rider per driver (updated if
 * they rate again).
 */
export const driverReviews = pgTable(
  "driver_reviews",
  {
    id: serial("id").primaryKey(),
    driverPhone: text("driver_phone").notNull(),
    riderPhone: text("rider_phone").notNull(),
    /** First name only: that's what is shown. */
    riderName: text("rider_name").notNull(),
    rideId: integer("ride_id").references(() => rides.id, { onDelete: "set null" }),
    /** 1 to 5. */
    stars: integer("stars").notNull(),
    comment: text("comment"),
    /** Hidden by a super admin (abusive, fake...). */
    hidden: boolean("hidden").default(false).notNull(),
    createdAt,
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("driver_reviews_driver_rider_uq").on(t.driverPhone, t.riderPhone), index("driver_reviews_driver_idx").on(t.driverPhone)],
);

/** Messages from riders and drivers to the Hamsafar team: ideas, problems, safety reports. */
export const feedback = pgTable(
  "feedback",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").$type<"idea" | "problem" | "safety" | "praise">().notNull(),
    role: text("role").$type<"rider" | "driver" | "other">().notNull(),
    message: text("message").notNull(),
    name: text("name"),
    /** Phone or email, if they want a reply. */
    contact: text("contact"),
    /** Page they wrote from, and the ride it was about, if any. */
    page: text("page"),
    rideSlug: text("ride_slug"),
    /** Hash of the sender's IP, only to limit how many messages one sender can post. */
    ipHash: text("ip_hash"),
    status: text("status").$type<"new" | "done">().default("new").notNull(),
    createdAt,
  },
  (t) => [index("feedback_created_idx").on(t.createdAt), index("feedback_ip_idx").on(t.ipHash)],
);

/**
 * WhatsApp phone checks. "send": we message the person a code; they type it in. "message": they send us a
 * WhatsApp containing the code, and the message coming from their number proves it's theirs.
 */
export const phoneVerifications = pgTable(
  "phone_verifications",
  {
    /** Random id the browser keeps while it waits. */
    id: text("id").primaryKey(),
    phone: text("phone").notNull(),
    method: text("method").$type<"send" | "message">().notNull(),
    /** sha256 of the code (never stored in clear). */
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("phone_verifications_phone_idx").on(t.phone)],
);

/* ---------- Identity checks ---------- */

export const idStatusEnum = pgEnum("id_status", ["none", "pending", "approved", "rejected"]);

/**
 * A person on Hamsafar, keyed by their (WhatsApp) phone number. Riders verify with CNIC + selfie (under 18:
 * B-form + a parent's CNIC); drivers also add their driving licence and car registration. Reviewed by a
 * super admin. Photos live (encrypted) in identity_docs.
 */
export const identities = pgTable(
  "identities",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull().unique(),
    idType: text("id_type").$type<"cnic" | "bform">().notNull(),
    /** 13 digits, no dashes. CNIC, or the B-form number for under-18s. */
    idNumber: text("id_number").notNull().unique(),
    fullName: text("full_name").notNull(),
    fatherName: text("father_name"),
    gender: genderEnum("gender").notNull(),
    /** "YYYY-MM-DD" */
    dob: text("dob").notNull(),
    idExpiry: text("id_expiry"),
    guardianName: text("guardian_name"),
    guardianCnic: text("guardian_cnic"),
    guardianRelation: text("guardian_relation"),
    licenseNumber: text("license_number"),
    licenseExpiry: text("license_expiry"),
    /** Who issued the licence: islamabad, punjab, sindh, kp, balochistan, ajk, gb. */
    licenseAuthority: text("license_authority"),
    /** The car's registration number, e.g. "LEA-2207". */
    vehicleReg: text("vehicle_reg"),
    /** The car's registration date (Excise checks such as MTMIS ask for it). */
    vehicleRegDate: text("vehicle_reg_date"),
    riderStatus: idStatusEnum("rider_status").default("none").notNull(),
    driverStatus: idStatusEnum("driver_status").default("none").notNull(),
    rejectReason: text("reject_reason"),
    /** Automatic checks that need a human look (gender digit, age, duplicate...). */
    warnings: jsonb("warnings").$type<string[]>().default([]).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: integer("reviewed_by").references(() => admins.id, { onDelete: "set null" }),
    /** The ID photos were deleted (ID_PHOTO_KEEP_DAYS after review); the checked details stay. */
    photosDeletedAt: timestamp("photos_deleted_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("identities_rider_status_idx").on(t.riderStatus), index("identities_driver_status_idx").on(t.driverStatus)],
);

/** ID photos, encrypted (AES-256-GCM). Only super admins can open them, and every view is logged. */
export const identityDocs = pgTable(
  "identity_docs",
  {
    id: serial("id").primaryKey(),
    identityId: integer("identity_id").notNull().references(() => identities.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"cnic_front" | "cnic_back" | "selfie" | "license" | "car_doc" | "car_photo" | "bform" | "guardian_front" | "guardian_back">().notNull(),
    mime: text("mime").notNull(),
    /** base64 of iv(12) + ciphertext + tag(16), when kept in the database (no file storage connected). */
    data: text("data"),
    /** The same encrypted bytes in file storage (Vercel Blob, private). One of data / blobUrl is set. */
    blobUrl: text("blob_url"),
    createdAt,
  },
  (t) => [index("identity_docs_identity_idx").on(t.identityId)],
);

/** Who opened which ID photo, when. */
export const idAccessLog = pgTable("id_access_log", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id").references(() => admins.id, { onDelete: "set null" }),
  identityId: integer("identity_id").references(() => identities.id, { onDelete: "cascade" }),
  docKind: text("doc_kind").notNull(),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
});

/** Browsers (e.g. the owner's phone) that get a notification when someone submits their ID. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id").notNull().references(() => admins.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt,
});

/** Small key/value settings the app creates itself (e.g. its push notification keys). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * WhatsApp messages to and from the business number (the admin inbox). Verification codes aren't kept.
 * `waId` is the other person's number (digits with country code).
 */
export const waMessages = pgTable(
  "wa_messages",
  {
    id: serial("id").primaryKey(),
    waId: text("wa_id").notNull(),
    /** Their WhatsApp profile name, when WhatsApp sends it. */
    name: text("name"),
    direction: text("direction").$type<"in" | "out">().notNull(),
    /** text, image, audio, video, document, sticker, location, contacts, reaction, ... */
    type: text("type").notNull(),
    /** The text, or a photo's caption, or a short description for other kinds. */
    body: text("body"),
    /** WhatsApp's id for the message (to skip repeats and follow delivery). */
    waMessageId: text("wa_message_id").unique(),
    /** Outgoing: sent, delivered, read or failed. */
    status: text("status"),
    error: text("error"),
    mediaId: text("media_id"),
    mime: text("mime"),
    fileName: text("file_name"),
    /** Admin who sent it (outgoing). */
    adminId: integer("admin_id").references(() => admins.id, { onDelete: "set null" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("wa_messages_wa_id_idx").on(t.waId, t.createdAt)],
);

/** A message's photo / voice note / file, saved when it arrives (WhatsApp's own links expire). */
export const waMedia = pgTable("wa_media", {
  messageId: integer("message_id")
    .primaryKey()
    .references(() => waMessages.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  /** base64 */
  data: text("data").notNull(),
});

/**
 * Site usage for the owner's analytics, as daily counts only: page views by section, searches by route
 * (and those that found no ride). `day` is "YYYY-MM-DD" in Pakistan time.
 */
export const usageDaily = pgTable(
  "usage_daily",
  {
    day: text("day").notNull(),
    /** "view" (key = section, e.g. "/r"), "search" / "search_empty" (key = "From → To"). */
    metric: text("metric").notNull(),
    key: text("key").notNull().default(""),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.metric, t.key] })],
);

/** One row per visitor per day, to count unique visitors. `hash` is a one-way code (no IP address is kept). */
export const visitorDays = pgTable(
  "visitor_days",
  {
    day: text("day").notNull(),
    hash: text("hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.hash] })],
);

/** Attempt counters for rate limits (sign-in, booking codes, ride creation). Keys never hold raw IP addresses. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export type Ride = typeof rides.$inferSelect;
export type RidePoint = typeof ridePoints.$inferSelect;
export type RideBooking = typeof rideBookings.$inferSelect;
export type DriverReview = typeof driverReviews.$inferSelect;
export type Feedback = typeof feedback.$inferSelect;
export type Identity = typeof identities.$inferSelect;
export type WaMessage = typeof waMessages.$inferSelect;
export type User = typeof users.$inferSelect;

/**
 * Hands a Google sign-in from the phone's browser tab to the Hamsafar app (Google doesn't allow signing in
 * inside an app's web view). One-time, short-lived; only the app that started the sign-in can use it (it must
 * show the secret whose hash is `challenge`). The code itself is stored only as a hash.
 */
export const appSignIns = pgTable("app_sign_ins", {
  codeHash: text("code_hash").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  challenge: text("challenge").notNull(),
  next: text("next").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Phones with the Hamsafar app that may get push notifications for a signed-in person (Firebase tokens). */
export const deviceTokens = pgTable(
  "device_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    platform: text("platform").$type<"android" | "ios">().notNull(),
    createdAt,
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("device_tokens_user_idx").on(t.userId)],
);

/**
 * Private chat between a driver and one rider who booked (text only). Open from booking until a day after the
 * ride; deleted with the booking, and on its own after CHAT_KEEP_DAYS. Admins never browse chats: a reported
 * chat is copied into a safety report (feedback) with the reporter's consent.
 */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => rideBookings.id, { onDelete: "cascade" }),
    sender: text("sender").$type<"driver" | "rider">().notNull(),
    body: text("body").notNull(),
    createdAt,
  },
  (t) => [index("chat_messages_booking_idx").on(t.bookingId, t.id), index("chat_messages_created_idx").on(t.createdAt)],
);
export type ChatMessage = typeof chatMessages.$inferSelect;

/**
 * "Notify me": a signed-in rider whose search found nothing asks to be told when a ride is offered on that
 * route. Matched like a search (lib/rides.ts); the rider gets an app notification. Ends after ROUTE_ALERT_DAYS.
 */
export const routeAlerts = pgTable(
  "route_alerts",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: rideKindEnum("kind").default("city").notNull(),
    fromName: text("from_name").notNull(),
    fromLat: doublePrecision("from_lat").notNull(),
    fromLng: doublePrecision("from_lng").notNull(),
    toName: text("to_name").notNull(),
    toLat: doublePrecision("to_lat").notNull(),
    toLng: doublePrecision("to_lng").notNull(),
    createdAt,
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("route_alerts_user_idx").on(t.userId), index("route_alerts_kind_idx").on(t.kind, t.expiresAt)],
);
export type RouteAlert = typeof routeAlerts.$inferSelect;

/**
 * A signed-in person's favourites: a carpool ride, a driver (all their rides), or a route search (from → to).
 * `key` makes each one unique: the ride id, the driver's phone, or "kind|from|to" place codes.
 */
export const favorites = pgTable(
  "favorites",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"ride" | "driver" | "route">().notNull(),
    key: text("key").notNull(),
    rideId: integer("ride_id").references(() => rides.id, { onDelete: "cascade" }),
    /** Drivers: their phone (never sent to the browser) and first name. */
    driverPhone: text("driver_phone"),
    driverName: text("driver_name"),
    /** Routes: the search's own place codes and names, and city / between cities. */
    rideKind: rideKindEnum("ride_kind"),
    fromCode: text("from_code"),
    toCode: text("to_code"),
    fromName: text("from_name"),
    toName: text("to_name"),
    createdAt,
  },
  (t) => [uniqueIndex("favorites_user_kind_key_uq").on(t.userId, t.kind, t.key), index("favorites_user_idx").on(t.userId)],
);
export type Favorite = typeof favorites.$inferSelect;
