CREATE TABLE `duel_rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL,
	`host_key` text NOT NULL,
	`guest_key` text,
	`host_seen` integer NOT NULL,
	`guest_seen` integer,
	`host_seq` integer DEFAULT 0 NOT NULL,
	`guest_seq` integer DEFAULT 0 NOT NULL,
	`host_data` text,
	`guest_data` text,
	`host_sdp` text,
	`guest_sdp` text
);
--> statement-breakpoint
CREATE INDEX `duels_expiry` ON `duel_rooms` (`expires`);