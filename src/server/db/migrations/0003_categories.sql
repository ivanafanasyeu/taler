CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`color` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `categories` (`id`, `kind`, `name`, `icon`, `color`) VALUES
	('b6833f28-86d2-46fd-be96-e74c63b53c52', 'income', 'Salary', 'briefcase', 'green'),
	('d3c6d24f-a448-453c-a95b-d209918da043', 'income', 'Gifts', 'gift', 'pink'),
	('71354633-a943-47fb-866a-b9e975c7b125', 'income', 'Other', 'dots', 'blue'),
	('eb3ccd9f-61cb-43b4-9e1d-576930dfae70', 'expense', 'Home', 'home', 'indigo'),
	('921f9318-f4cb-44c6-8de9-e448820616e2', 'expense', 'Food', 'food', 'orange'),
	('4c01141f-0cb4-475b-99a5-5d7ab7488428', 'expense', 'Transport', 'bus', 'cyan'),
	('48223eef-272b-485e-8885-d47061f75faa', 'expense', 'Travel', 'plane', 'teal'),
	('4a0023a7-4ea4-491a-9626-dbc8c7df1e2b', 'expense', 'Health', 'health', 'red'),
	('2a42546d-cc60-4f27-a2a8-6000779c3257', 'expense', 'Fun', 'game', 'grape'),
	('391062ae-8420-4735-9a4a-a752bb936dde', 'expense', 'Other', 'dots', 'yellow');
--> statement-breakpoint
CREATE TABLE `__new_planned_items` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`from_account_id` text,
	`to_account_id` text,
	`to_amount` integer,
	`category_id` text,
	`date` text NOT NULL,
	`repeat_unit` text,
	`repeat_every` integer,
	`end_date` text,
	`enabled` integer NOT NULL
);
--> statement-breakpoint
-- Rounds like `roundCents` in src/forecast/money.ts, so amounts stay what the forecast showed.
INSERT INTO `__new_planned_items` (`id`, `kind`, `name`, `amount`, `from_account_id`, `to_account_id`, `to_amount`, `category_id`, `date`, `repeat_unit`, `repeat_every`, `end_date`, `enabled`)
WITH `known_rates` (`currency`, `per_euro`) AS (
	SELECT 'EUR', 1.0 UNION ALL SELECT `currency`, `per_euro` FROM `rates`
)
SELECT
	`item`.`id`,
	CASE
		WHEN `item`.`from_account_id` IS NULL THEN 'income'
		WHEN `item`.`to_account_id` IS NULL THEN 'expense'
		ELSE 'transfer'
	END,
	`item`.`name`,
	CASE
		WHEN `item`.`currency` <> coalesce(`source`.`currency`, `target`.`currency`) THEN max(1, CAST(round(`item`.`amount` * `own_rate`.`per_euro` / `item_rate`.`per_euro` * (1 + 8.881784197001252e-16)) AS INTEGER))
		ELSE `item`.`amount`
	END,
	`item`.`from_account_id`,
	`item`.`to_account_id`,
	CASE
		WHEN `source`.`currency` <> `target`.`currency` THEN CASE
			WHEN `item`.`currency` = `target`.`currency` THEN `item`.`amount`
			ELSE max(1, CAST(round(`item`.`amount` * `target_rate`.`per_euro` / `item_rate`.`per_euro` * (1 + 8.881784197001252e-16)) AS INTEGER))
		END
	END,
	NULL,
	`item`.`date`,
	`item`.`repeat_unit`,
	`item`.`repeat_every`,
	`item`.`end_date`,
	`item`.`enabled`
FROM `planned_items` AS `item`
LEFT JOIN `accounts` AS `source` ON `source`.`id` = `item`.`from_account_id`
LEFT JOIN `accounts` AS `target` ON `target`.`id` = `item`.`to_account_id`
LEFT JOIN `known_rates` AS `item_rate` ON `item_rate`.`currency` = `item`.`currency`
LEFT JOIN `known_rates` AS `own_rate` ON `own_rate`.`currency` = coalesce(`source`.`currency`, `target`.`currency`)
LEFT JOIN `known_rates` AS `target_rate` ON `target_rate`.`currency` = `target`.`currency`;
--> statement-breakpoint
DROP TABLE `planned_items`;
--> statement-breakpoint
ALTER TABLE `__new_planned_items` RENAME TO `planned_items`;
