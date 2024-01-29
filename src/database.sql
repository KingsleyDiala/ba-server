-- Create a new database called 'tickets'
CREATE DATABASE tickets;

-- STUDENTS TABLE
CREATE TABLE students(
  id BIGINT PRIMARY KEY UNIQUE NOT NULL,
  first_name VARCHAR(50) NOT NULL,
  last_name VARCHAR(50) NOT NULL,
  gender VARCHAR(10),
  birthday DATE,
  email VARCHAR(40),
  telephone VARCHAR(20),
  address VARCHAR(100),
  city CHAR(30),
  date_created DATE NOT NULL DEFAULT CURRENT_DATE,
  time_created TIME NOT NULL DEFAULT CURRENT_TIME,
  postCode VARCHAR
);

-- TICKET TABLE
CREATE TABLE tickets(
  id BIGINT PRIMARY KEY UNIQUE NOT NULL,
  created_at DATE NOT NULL,
  student_id BIGINT REFERENCES students(id),
  units INTEGER NOT NULL,
  price NUMERIC NOT NULL,
  drive_type VARCHAR(20) NOT NULL,
  comment VARCHAR(200),
  payment_method VARCHAR(20),
  paid BOOLEAN
);

-- ORDER TABLE
CREATE TABLE orders(
  id BIGINT PRIMARY KEY UNIQUE,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_time TIME NOT NULL DEFAULT CURRENT_TIME
  -- userId INTEGER REFERENCES users(id),
  -- ticketId INTEGER REFERENCES tickets(id)
);

-- USERS TABLE
CREATE TABLE users(
  id BIGINT PRIMARY KEY UNIQUE,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  first_name VARCHAR(20),
  last_name VARCHAR(20),
  admin boolean NOT NULL,
  email VARCHAR(40) NOT NULL,
  password VARCHAR(200) NOT NULL
);

-- INVOICE TABLE
CREATE TABLE invoices (
  id BIGINT PRIMARY KEY UNIQUE,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_time TIME NOT NULL DEFAULT CURRENT_TIME,
  invoice_no VARCHAR(10) UNIQUE,
  ticket_id BIGINT REFERENCES tickets(id),
  student_id BIGINT REFERENCES students(id)
);

-- APP THEME TABLE
create table dashboard_theme (
  dashboard_theme_id serial primary key,
  user_id bigint references users(id),
  layout_type char(15) default 'vertical',
  layout_color char(10) default 'light',
  layout_width char(10) default 'fluid',
  menu_position char(15) default 'fixed',
  sidebar_type char(15) default 'default',
  sidebar_theme char(15) default 'gradient',
  topbar_theme char(10) default 'light'
);

-- TRIGGER FUNCTION TO trim_column_value TRIM VALUE (REMOVE WHITESPACE)
CREATE OR REPLACE FUNCTION trim_column_value()
  RETURNS TRIGGER AS $$
BEGIN
  NEW.layout_type = TRIM(NEW.layout_type);
  NEW.layout_color = TRIM(NEW.layout_color);
  NEW.layout_width = TRIM(NEW.layout_width);
  NEW.menu_position = TRIM(NEW.menu_position);
  NEW.sidebar_type = TRIM(NEW.sidebar_type);
  NEW.sidebar_theme = TRIM(NEW.sidebar_theme);
  NEW.topbar_theme = TRIM(NEW.topbar_theme);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- TRIGGER TO TRIM COLUMNS ON INSERT AND UPDATE TO dashboard_theme TABLE
CREATE TRIGGER trim_columns_trigger
  BEFORE INSERT OR UPDATE ON dashboard_theme
  FOR EACH ROW
  EXECUTE FUNCTION trim_column_value();
