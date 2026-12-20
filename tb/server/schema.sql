-- Task Buddy schema (phases 1-4). Run in MySQL Workbench or: mysql -u root -p < database/schema.sql
CREATE DATABASE IF NOT EXISTS taskbuddy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE taskbuddy;

CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  daily_hours   DECIMAL(3,1) NOT NULL DEFAULT 4.0,   -- hours per working day the user can give to work
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT chk_daily_hours CHECK (daily_hours >= 0.5 AND daily_hours <= 16)
) ENGINE=InnoDB;

CREATE TABLE projects (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  description TEXT NULL,
  owner_id    INT UNSIGNED NOT NULL,
  deadline    DATE NULL,
  status      ENUM('active','archived') NOT NULL DEFAULT 'active',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  KEY idx_projects_owner (owner_id)
) ENGINE=InnoDB;

CREATE TABLE project_members (
  project_id INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  role       ENUM('owner','member') NOT NULL DEFAULT 'member',
  joined_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, user_id),
  CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_user    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  KEY idx_pm_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE tasks (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id     INT UNSIGNED NOT NULL,
  title          VARCHAR(200) NOT NULL,
  description    TEXT NULL,
  status         ENUM('todo','in_progress','waiting','review','done') NOT NULL DEFAULT 'todo',
  priority       ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
  due_date       DATE NULL,
  estimate_hours DECIMAL(5,1) NULL,                  -- NULL = not estimated yet
  next_action    VARCHAR(255) NULL,
  assignee_id    INT UNSIGNED NULL,
  created_by     INT UNSIGNED NOT NULL,
  completed_at   TIMESTAMP NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_project  FOREIGN KEY (project_id)  REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_creator  FOREIGN KEY (created_by)  REFERENCES users(id),
  CONSTRAINT chk_estimate CHECK (estimate_hours IS NULL OR (estimate_hours > 0 AND estimate_hours <= 999)),
  KEY idx_tasks_project_status (project_id, status),
  KEY idx_tasks_assignee_status (assignee_id, status),
  KEY idx_tasks_due (due_date)
) ENGINE=InnoDB;
-- Task health (on track / due soon / overdue / blocked) is calculated, not stored.

CREATE TABLE task_dependencies (
  task_id       INT UNSIGNED NOT NULL,   -- this task...
  depends_on_id INT UNSIGNED NOT NULL,   -- ...cannot proceed until this one is done
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, depends_on_id),
  CONSTRAINT fk_dep_task FOREIGN KEY (task_id)       REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_dep_on   FOREIGN KEY (depends_on_id) REFERENCES tasks(id) ON DELETE CASCADE,
  -- Self-dependency and loops are blocked in the API (MySQL cannot CHECK columns used in cascading foreign keys)
  KEY idx_dep_on (depends_on_id)
) ENGINE=InnoDB;

CREATE TABLE comments (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id    INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  body       TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comments_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users(id),
  KEY idx_comments_task (task_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE activity_logs (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NULL,
  task_id    INT UNSIGNED NULL,
  action     VARCHAR(40)  NOT NULL,
  detail     VARCHAR(300) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_log_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_log_user    FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_log_project (project_id, created_at)
) ENGINE=InnoDB;
