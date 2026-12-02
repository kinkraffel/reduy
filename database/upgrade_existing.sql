USE db_pantiasuhan;
CREATE TABLE IF NOT EXISTS iws(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,guild_id VARCHAR(25) NOT NULL,name VARCHAR(150) NOT NULL,description TEXT NULL,status ENUM('open','closed') NOT NULL DEFAULT 'open',created_by VARCHAR(25) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS iws_registrations(iws_id INT UNSIGNED NOT NULL,team_id INT UNSIGNED NOT NULL,PRIMARY KEY(iws_id,team_id),FOREIGN KEY(iws_id) REFERENCES iws(id) ON DELETE CASCADE,FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS iws_logs(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,iws_id INT UNSIGNED NOT NULL,team_a_id INT UNSIGNED NOT NULL,team_b_id INT UNSIGNED NOT NULL,score_a INT UNSIGNED NOT NULL,score_b INT UNSIGNED NOT NULL,recorded_by VARCHAR(25) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(iws_id) REFERENCES iws(id) ON DELETE CASCADE,FOREIGN KEY(team_a_id) REFERENCES teams(id) ON DELETE CASCADE,FOREIGN KEY(team_b_id) REFERENCES teams(id) ON DELETE CASCADE);


CREATE TABLE IF NOT EXISTS recruitment_tickets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  guild_id VARCHAR(25) NOT NULL,
  discord_id VARCHAR(25) NOT NULL,
  channel_id VARCHAR(25) NOT NULL,
  status ENUM('open','accepted','rejected','closed') NOT NULL DEFAULT 'open',
  claimed_by VARCHAR(25) NULL,
  reviewed_by VARCHAR(25) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  KEY idx_ticket_guild_status (guild_id, status),
  KEY idx_ticket_channel (guild_id, channel_id),
  KEY idx_ticket_applicant (guild_id, discord_id)
);
