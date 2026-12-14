CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  interests text[] NOT NULL DEFAULT '{}',
  avatar_data text CHECK (avatar_data IS NULL OR (char_length(avatar_data) <= 700000 AND avatar_data LIKE 'data:image/%;base64,%')),
  date_of_birth date,
  user_group text NOT NULL CHECK (user_group IN ('junior','campus','pro')),
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin','moderator')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','closed')),
  guardian_consent_status text NOT NULL DEFAULT 'not_required' CHECK (guardian_consent_status IN ('not_required','pending','approved','rejected')),
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_data text;
CREATE INDEX IF NOT EXISTS users_group_status_idx ON users(user_group,status);

CREATE TABLE IF NOT EXISTS wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  balance integer NOT NULL DEFAULT 10 CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS skill_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  category text NOT NULL,
  level text NOT NULL CHECK (level IN ('Beginner','Intermediate','Advanced')),
  duration_minutes integer NOT NULL CHECK (duration_minutes IN (30,60)),
  credit_cost integer NOT NULL CHECK (credit_cost BETWEEN 1 AND 5),
  accepts_exchange boolean NOT NULL DEFAULT false,
  exchange_wants text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending_moderation' CHECK (status IN ('pending_moderation','active','inactive','rejected','removed')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS offers_active_created_idx ON skill_offers(status,created_at DESC);
CREATE INDEX IF NOT EXISTS offers_mentor_idx ON skill_offers(mentor_id,status);
ALTER TABLE skill_offers ADD COLUMN IF NOT EXISTS accepts_exchange boolean NOT NULL DEFAULT false;
ALTER TABLE skill_offers ADD COLUMN IF NOT EXISTS exchange_wants text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS time_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES skill_offers(id),
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','booked','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  UNIQUE (offer_id,start_time)
);
CREATE INDEX IF NOT EXISTS slots_available_start_idx ON time_slots(status,start_time);

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code text NOT NULL UNIQUE DEFAULT ('SS-' || upper(substr(encode(gen_random_bytes(12),'hex'),1,12))),
  learner_id uuid NOT NULL REFERENCES users(id),
  mentor_id uuid NOT NULL REFERENCES users(id),
  offer_id uuid NOT NULL REFERENCES skill_offers(id),
  slot_id uuid NOT NULL REFERENCES time_slots(id),
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','cancelled')),
  credits_cost integer NOT NULL CHECK (credits_cost BETWEEN 1 AND 5),
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  cancelled_at timestamptz,
  CHECK (learner_id <> mentor_id),
  UNIQUE (learner_id,idempotency_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_slot ON bookings(slot_id) WHERE status = 'booked';
CREATE INDEX IF NOT EXISTS bookings_learner_time_idx ON bookings(learner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_mentor_time_idx ON bookings(mentor_id,created_at DESC);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES wallets(id),
  booking_id uuid REFERENCES bookings(id),
  type text NOT NULL CHECK (type IN ('starter','booking','refund','earning','adjustment')),
  amount integer NOT NULL,
  idempotency_key text,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (wallet_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS ledger_wallet_created_idx ON ledger_entries(wallet_id,created_at DESC);

CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  learner_id uuid NOT NULL REFERENCES users(id),
  mentor_id uuid NOT NULL REFERENCES users(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'general',
  related_booking_id uuid REFERENCES bookings(id),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id,is_read,created_at DESC);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id),
  reported_user_id uuid REFERENCES users(id),
  offer_id uuid REFERENCES skill_offers(id),
  booking_id uuid REFERENCES bookings(id),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 5 AND 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS reports_status_created_idx ON reports(status,created_at);

CREATE TABLE IF NOT EXISTS mentor_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  skill_category text NOT NULL,
  evidence_note text NOT NULL DEFAULT '' CHECK (char_length(evidence_note) <= 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewer_id uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE TABLE IF NOT EXISTS skill_exchange_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES users(id),
  recipient_id uuid NOT NULL REFERENCES users(id),
  target_offer_id uuid NOT NULL REFERENCES skill_offers(id),
  offered_offer_id uuid NOT NULL REFERENCES skill_offers(id),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> recipient_id),
  CHECK (target_offer_id <> offered_offer_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_exchange_pair ON skill_exchange_requests(requester_id,recipient_id,target_offer_id,offered_offer_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS exchange_inbox_idx ON skill_exchange_requests(recipient_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS exchange_outbox_idx ON skill_exchange_requests(requester_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'pilot' CHECK (status IN ('pilot','active','paused','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS institution_members (
  institution_id uuid NOT NULL REFERENCES institutions(id),
  user_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL DEFAULT 'student',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id,user_id)
);
CREATE TABLE IF NOT EXISTS learning_paths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL,
  level text NOT NULL CHECK (level IN ('Beginner','Intermediate','Advanced')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS learning_path_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id uuid NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
  offer_id uuid REFERENCES skill_offers(id),
  step_order integer NOT NULL CHECK (step_order > 0),
  title text NOT NULL,
  UNIQUE(path_id,step_order)
);
CREATE TABLE IF NOT EXISTS learning_progress (
  user_id uuid NOT NULL REFERENCES users(id),
  step_id uuid NOT NULL REFERENCES learning_path_steps(id),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,step_id)
);
CREATE TABLE IF NOT EXISTS certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  path_id uuid NOT NULL REFERENCES learning_paths(id),
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,path_id)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION create_new_user_wallet() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO wallets(user_id,balance) VALUES (NEW.id,10);
  INSERT INTO ledger_entries(wallet_id,type,amount,idempotency_key,note)
    SELECT id,'starter',10,'starter:' || NEW.id::text,'Welcome credits' FROM wallets WHERE user_id=NEW.id;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS users_create_wallet ON users;
CREATE TRIGGER users_create_wallet AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION create_new_user_wallet();
