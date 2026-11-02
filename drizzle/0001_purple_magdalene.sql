CREATE TABLE `noor_upload_parts` (
	`owner_id` text NOT NULL,
	`upload_id` text NOT NULL,
	`part_number` integer NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`etag` text,
	`status` text NOT NULL,
	`lock_id` text,
	`lock_until` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`owner_id`, `upload_id`, `part_number`)
);
--> statement-breakpoint
CREATE TABLE `noor_uploads` (
	`owner_id` text NOT NULL,
	`upload_id` text NOT NULL,
	`object_key` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`parts` integer NOT NULL,
	`r2_id` text,
	`status` text NOT NULL,
	`lock_id` text,
	`lock_until` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `upload_id`)
);
