CREATE TABLE `noor_files` (
	`owner_id` text NOT NULL,
	`file_id` text NOT NULL,
	`object_key` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`content` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `file_id`)
);
--> statement-breakpoint
CREATE TABLE `noor_operations` (
	`owner_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`request_hash` text NOT NULL,
	`revision` integer NOT NULL,
	`result` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `operation_id`)
);
--> statement-breakpoint
CREATE TABLE `noor_backup_receipts` (
	`owner_id` text NOT NULL,
	`receipt_id` text NOT NULL,
	`revision` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`consumed` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`owner_id`, `receipt_id`)
);
--> statement-breakpoint
CREATE TABLE `noor_restore_history` (
	`owner_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`revision` integer NOT NULL,
	`data` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `operation_id`)
);
--> statement-breakpoint
CREATE TABLE `noor_workspaces` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`data` text NOT NULL,
	`last_operation` text,
	`updated_at` text NOT NULL
);
