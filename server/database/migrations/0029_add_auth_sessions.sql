CREATE TABLE `auth_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`passcode_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
