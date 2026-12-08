CREATE TABLE "bus_attendance" (
	"rider_id" integer NOT NULL,
	"date" text NOT NULL,
	"coming" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bus_attendance_rider_id_date_pk" PRIMARY KEY("rider_id","date")
);
--> statement-breakpoint
CREATE TABLE "buses" (
	"id" serial PRIMARY KEY NOT NULL,
	"org_id" integer NOT NULL,
	"name" text NOT NULL,
	"driver_name" text,
	"driver_phone" text,
	"driver_email" text,
	"morning_time" text,
	"evening_time" text,
	"stops" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "riders" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "riders" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "riders" ADD COLUMN "bus_id" integer;--> statement-breakpoint
ALTER TABLE "bus_attendance" ADD CONSTRAINT "bus_attendance_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buses" ADD CONSTRAINT "buses_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "buses_org_name_uq" ON "buses" USING btree ("org_id","name");--> statement-breakpoint
CREATE INDEX "buses_driver_email_idx" ON "buses" USING btree ("driver_email");--> statement-breakpoint
ALTER TABLE "riders" ADD CONSTRAINT "riders_bus_id_buses_id_fk" FOREIGN KEY ("bus_id") REFERENCES "public"."buses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "riders_org_email_uq" ON "riders" USING btree ("org_id","email");--> statement-breakpoint
CREATE INDEX "riders_email_idx" ON "riders" USING btree ("email");