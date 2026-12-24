CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`currency` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `balances` (
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`account_id`, `date`)
);
--> statement-breakpoint
CREATE TABLE `planned_items` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`from_account_id` text,
	`to_account_id` text,
	`date` text NOT NULL,
	`repeat_unit` text,
	`repeat_every` integer,
	`end_date` text,
	`enabled` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rates` (
	`currency` text PRIMARY KEY NOT NULL,
	`per_euro` real NOT NULL,
	`date` text NOT NULL,
	`checked_at` integer NOT NULL
);
