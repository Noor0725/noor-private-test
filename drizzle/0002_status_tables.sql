CREATE TABLE `noor_status_events` (
	`owner_id` text NOT NULL,
	`source_id` text NOT NULL,
	`event_id` text NOT NULL,
	`task_id` text NOT NULL,
	`body_hash` text NOT NULL,
	`sequence` integer NOT NULL,
	`observed_at` text NOT NULL,
	`received_at` text NOT NULL,
	`status` text NOT NULL,
	`evidence_code` text NOT NULL,
	`disposition` text NOT NULL,
	PRIMARY KEY(`owner_id`, `source_id`, `event_id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `noor_status_events_source_sequence_unique` ON `noor_status_events` (`owner_id`,`source_id`,`task_id`,`sequence`);--> statement-breakpoint
CREATE TABLE `noor_status_heads` (
	`owner_id` text NOT NULL,
	`source_id` text NOT NULL,
	`task_id` text NOT NULL,
	`event_id` text NOT NULL,
	`sequence` integer NOT NULL,
	`observed_at` text NOT NULL,
	`received_at` text NOT NULL,
	`status` text NOT NULL,
	`evidence_code` text NOT NULL,
	PRIMARY KEY(`owner_id`, `source_id`, `task_id`)
);
