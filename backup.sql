--
-- PostgreSQL database dump
--

-- Dumped from database version 16.8 (Postgres.app)
-- Dumped by pg_dump version 16.8 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


--
-- Name: Action; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Action" AS ENUM (
    'CREATE',
    'UPDATE',
    'DELETE'
);


--
-- Name: Day; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Day" AS ENUM (
    'Montag',
    'Dienstag',
    'Mittwoch',
    'Donnerstag',
    'Freitag',
    'Samstag',
    'Sonntag'
);


--
-- Name: DrivingTrainingStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."DrivingTrainingStatus" AS ENUM (
    'SCHEDULED',
    'COMPLETED',
    'CANCELLED'
);


--
-- Name: InvoiceStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InvoiceStatus" AS ENUM (
    'DRAFT',
    'SENT',
    'PAID',
    'OVERDUE',
    'VOID'
);


--
-- Name: TestStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TestStatus" AS ENUM (
    'SCHEDULED',
    'PENDING',
    'PASSED',
    'FAILED'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: AuditLog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AuditLog" (
    id character varying(20) NOT NULL,
    entity text NOT NULL,
    entity_id text NOT NULL,
    action public."Action" NOT NULL,
    old_value jsonb,
    "newValue" jsonb,
    user_id text,
    "timestamp" timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: Availability; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Availability" (
    id text DEFAULT gen_random_uuid() NOT NULL,
    day public."Day" NOT NULL,
    from_time character varying(10) NOT NULL,
    till_time character varying(10) NOT NULL,
    created_at timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) without time zone,
    instructor_id text NOT NULL,
    user_id text,
    is_available boolean DEFAULT true NOT NULL
);


--
-- Name: Availability_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Availability_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Availability_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Availability_id_seq" OWNED BY public."Availability".id;


--
-- Name: Benefactor; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Benefactor" (
    id character varying(50) NOT NULL,
    address character varying(80) NOT NULL,
    city character varying(30) NOT NULL,
    postcode character varying(10) NOT NULL,
    telephone character varying(20) NOT NULL,
    email character varying(50) NOT NULL,
    info character varying(200),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    additional_address character varying(80),
    balance numeric(65,2) DEFAULT 0.00 NOT NULL,
    branch_id text NOT NULL,
    name character varying(50) NOT NULL,
    payment_method_id text NOT NULL,
    telephone_office character varying(20),
    status character varying(20) DEFAULT 'Aktiv'::character varying NOT NULL,
    paid numeric(65,2) DEFAULT 0.00,
    total numeric(65,2) DEFAULT 0.00
);


--
-- Name: Branch; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Branch" (
    id character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    address character varying(80) NOT NULL,
    city character varying(30) NOT NULL,
    postcode character varying(10) NOT NULL,
    country character varying(30) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: Class; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Class" (
    id character varying(50) NOT NULL,
    name character varying(25) NOT NULL,
    description character varying(100),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    category character varying(25) NOT NULL,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: DrivingInstructor; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."DrivingInstructor" (
    id character varying(10) NOT NULL,
    first_name character varying(25) NOT NULL,
    last_name character varying(25) NOT NULL,
    middle_name character varying(25),
    gender character varying(15) NOT NULL,
    birthday character varying(10) NOT NULL,
    email character varying(50) NOT NULL,
    telephone character varying(20) NOT NULL,
    address character varying(80),
    city character varying(30),
    postcode character varying(10),
    training_classes text[],
    active_since timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP,
    active_till timestamp(3) without time zone,
    also_active_at character varying(50),
    password character varying(200),
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    status character varying(10),
    country character varying(50),
    salutation character varying(10),
    additional_info character varying(500),
    image_id text,
    "branch_Id" text
);


--
-- Name: Image; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Image" (
    file_name character varying(255) NOT NULL,
    file_type character varying(55) NOT NULL,
    file_size integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    url character varying(255) NOT NULL,
    app_url character varying(255),
    file_hash character varying(255),
    id text DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: Invoice; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Invoice" (
    id text NOT NULL,
    issue_date timestamp without time zone NOT NULL,
    due_date timestamp without time zone NOT NULL,
    student_id text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    status public."InvoiceStatus" NOT NULL,
    archived_at timestamp without time zone,
    invoice_number integer NOT NULL
);


--
-- Name: Invoice_invoice_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Invoice_invoice_number_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Invoice_invoice_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Invoice_invoice_number_seq" OWNED BY public."Invoice".invoice_number;


--
-- Name: Order; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Order" (
    id character varying(20) NOT NULL,
    order_number character varying(10) NOT NULL,
    total_price numeric(65,2) NOT NULL,
    order_date timestamp without time zone NOT NULL,
    shipping_info character varying(100) NOT NULL,
    payment_info character varying(100) NOT NULL,
    status boolean NOT NULL,
    deleted_at timestamp without time zone,
    student_id text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at timestamp without time zone
);


--
-- Name: PasswordResetToken; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PasswordResetToken" (
    id character varying(20) NOT NULL,
    user_id character varying(10) NOT NULL,
    token character varying(200) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_used boolean DEFAULT false NOT NULL,
    archived_at timestamp without time zone
);


--
-- Name: Permission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Permission" (
    id character varying(20) NOT NULL,
    name character varying(50) NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: PriceList; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PriceList" (
    name character varying(25) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    is_standard boolean DEFAULT false,
    id text DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: PriceListEntryType; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PriceListEntryType" (
    name character varying(255) NOT NULL,
    description character varying(255),
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at timestamp(6) without time zone,
    deleted_at timestamp(6) without time zone,
    id text DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: PriceListItem; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PriceListItem" (
    id text DEFAULT gen_random_uuid() NOT NULL,
    description character varying(200) NOT NULL,
    main_class_price double precision NOT NULL,
    additional_class_price double precision DEFAULT 0.00,
    upgrade_price double precision DEFAULT 0.00,
    status character varying(15) DEFAULT 'Aktiv'::character varying,
    archived_at timestamp(6) without time zone,
    deleted_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    price_list_id text NOT NULL,
    tax_rate_id text NOT NULL,
    entry_type_id text NOT NULL,
    class_id text NOT NULL,
    print_contract boolean DEFAULT false NOT NULL
);


--
-- Name: PriceListItem_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PriceListItem_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PriceListItem_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PriceListItem_id_seq" OWNED BY public."PriceListItem".id;


--
-- Name: Role; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Role" (
    id character varying(20) NOT NULL,
    name character varying(50) NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: RolePermission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."RolePermission" (
    role_id text NOT NULL,
    permission_id text NOT NULL,
    deleted_at timestamp without time zone,
    id character varying(20) NOT NULL,
    archived_at timestamp without time zone
);


--
-- Name: Student; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Student" (
    id character varying(10) NOT NULL,
    first_name character varying(50) NOT NULL,
    last_name character varying(50) NOT NULL,
    middle_name character varying(50),
    gender character varying(10) NOT NULL,
    birthday character varying(50) NOT NULL,
    email character varying(50) NOT NULL,
    telephone character varying(20) NOT NULL,
    address character varying(80) NOT NULL,
    city character varying(30) NOT NULL,
    postcode character varying(10) NOT NULL,
    registered_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP,
    salutation character varying(10),
    issue_type character varying(30),
    language character varying(50),
    citizenship character varying(100),
    visual_aid boolean DEFAULT false,
    deleted_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    application_date timestamp without time zone,
    archived_at timestamp without time zone,
    extra_personal_info character varying(500),
    extra_training_info character varying(500),
    place_of_birth character varying(50),
    return_number character varying(20),
    test_center character varying(50),
    title character varying(20),
    balance numeric(65,2) DEFAULT 0.00,
    paid numeric(65,2) DEFAULT 0.00,
    country character varying(100),
    expiration_date timestamp without time zone,
    total numeric(65,2) DEFAULT 0.00,
    branch_id text,
    registration_date timestamp without time zone,
    status character varying(20) DEFAULT 'Aktiv'::character varying,
    price_list_id text,
    image_id text
);


--
-- Name: StudentPaymentMethod; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."StudentPaymentMethod" (
    id character varying(50) NOT NULL,
    name character varying(25) NOT NULL,
    description character varying(500),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: TaxRate; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TaxRate" (
    rate double precision NOT NULL,
    description character varying(255) NOT NULL,
    applicable_rules character varying(255) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at timestamp(6) without time zone,
    deleted_at timestamp(6) without time zone,
    id text DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: TestPlanner; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TestPlanner" (
    id character varying(20) NOT NULL,
    type character varying(25) NOT NULL,
    test_center_id character varying(50) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    notes character varying(500),
    date character varying(40) NOT NULL,
    seats_available integer NOT NULL,
    seats_booked integer DEFAULT 0 NOT NULL,
    status character varying(15) DEFAULT 'Geplant'::character varying NOT NULL,
    class_id text NOT NULL
);


--
-- Name: Theme; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Theme" (
    id character varying(20) NOT NULL,
    user_id text NOT NULL,
    color_scheme character varying(10) DEFAULT 'light'::character varying NOT NULL,
    layout_style character varying(10) DEFAULT 'beryllium'::character varying NOT NULL,
    color_palette character varying(10) DEFAULT 'blue'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: Ticket; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Ticket" (
    id character varying(10) NOT NULL,
    valid boolean DEFAULT true NOT NULL,
    student_id text NOT NULL,
    units integer NOT NULL,
    price numeric(65,2) NOT NULL,
    drive_type character varying(20) NOT NULL,
    comment character varying(200),
    payment_method character varying(20) NOT NULL,
    paid boolean DEFAULT false NOT NULL,
    order_id text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: TrainingAppointment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TrainingAppointment" (
    type character varying(25) NOT NULL,
    status character varying(10) DEFAULT 'ausstehend'::character varying NOT NULL,
    price numeric(65,2),
    instructor_id text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    student_id text NOT NULL,
    archived_at timestamp without time zone,
    vehicle_id text,
    notes character varying(500),
    test_info_id text,
    class_id text NOT NULL,
    units integer,
    "end" timestamp(6) without time zone NOT NULL,
    is_paid boolean DEFAULT false NOT NULL,
    start timestamp(6) without time zone NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    id text DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: TrainingCourse; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TrainingCourse" (
    id character varying(10) NOT NULL,
    name character varying(50) NOT NULL,
    description character varying(1000),
    start_date timestamp without time zone NOT NULL,
    end_date timestamp without time zone NOT NULL,
    max_participants character varying(10) NOT NULL,
    bookable_online boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    overbooking boolean DEFAULT false NOT NULL,
    status character varying(10) DEFAULT 'Demnächst'::character varying NOT NULL
);


--
-- Name: TrainingHours; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TrainingHours" (
    id text NOT NULL,
    class_id text NOT NULL,
    type character varying(25) NOT NULL,
    mandatory_hours integer NOT NULL,
    created_at timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) without time zone,
    updated_at timestamp(3) without time zone NOT NULL,
    archived_at timestamp(6) without time zone,
    mins_per_hour integer DEFAULT 0 NOT NULL
);


--
-- Name: TrainingPayment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TrainingPayment" (
    id character varying(50) NOT NULL,
    subject character varying(25) NOT NULL,
    price numeric(65,2) NOT NULL,
    class_id text,
    student_id text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    training_appointment_id text
);


--
-- Name: TrainingProgress; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TrainingProgress" (
    id text NOT NULL,
    mandatory_hours integer NOT NULL,
    completed_hours integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    student_id text NOT NULL,
    class_id text NOT NULL,
    archived_at timestamp without time zone,
    updated_at timestamp(3) without time zone NOT NULL,
    type character varying(25) NOT NULL
);


--
-- Name: Tuv; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Tuv" (
    id character varying(50) NOT NULL,
    name character varying(50) NOT NULL,
    city character varying(30) NOT NULL,
    postcode character varying(10) NOT NULL,
    description character varying(100),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone,
    address character varying(80) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    country character varying(50) NOT NULL
);


--
-- Name: User; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."User" (
    id character varying(10) NOT NULL,
    first_name character varying(25) NOT NULL,
    last_name character varying(25) NOT NULL,
    middle_name character varying(25),
    email character varying(50) NOT NULL,
    password character varying(200) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: UserRole; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."UserRole" (
    user_id text NOT NULL,
    role_id text NOT NULL,
    deleted_at timestamp without time zone,
    id character varying(20) NOT NULL,
    archived_at timestamp without time zone
);


--
-- Name: Vehicle; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Vehicle" (
    id character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    license_plate character varying(20) NOT NULL,
    chassis_no character varying(50) NOT NULL,
    transmission character varying(10) NOT NULL,
    status character varying(30) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp without time zone,
    archived_at timestamp without time zone
);


--
-- Name: _BenefactorToStudent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_BenefactorToStudent" (
    "A" character varying(50) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _ClassToDrivingInstructor; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_ClassToDrivingInstructor" (
    "A" character varying(50) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _ClassToStudent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_ClassToStudent" (
    "A" character varying(50) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _ClassToTrainingCourse; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_ClassToTrainingCourse" (
    "A" character varying(50) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _ClassToVehicle; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_ClassToVehicle" (
    "A" character varying(50) NOT NULL,
    "B" character varying(50) NOT NULL
);


--
-- Name: _DrivingInstructorToStudent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_DrivingInstructorToStudent" (
    "A" character varying(10) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _DrivingInstructorToVehicle; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_DrivingInstructorToVehicle" (
    "A" character varying(10) NOT NULL,
    "B" character varying(50) NOT NULL
);


--
-- Name: _ImageToUser; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_ImageToUser" (
    "B" character varying(10) NOT NULL,
    "A" text NOT NULL
);


--
-- Name: _InvoiceToOrder; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_InvoiceToOrder" (
    "A" text NOT NULL,
    "B" character varying(20) NOT NULL
);


--
-- Name: _StudentPaymentMethodToTrainingPayment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_StudentPaymentMethodToTrainingPayment" (
    "A" character varying(50) NOT NULL,
    "B" character varying(50) NOT NULL
);


--
-- Name: _StudentToStudentPaymentMethod; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_StudentToStudentPaymentMethod" (
    "A" character varying(10) NOT NULL,
    "B" character varying(50) NOT NULL
);


--
-- Name: _StudentToTestPlanner; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_StudentToTestPlanner" (
    "A" character varying(10) NOT NULL,
    "B" character varying(20) NOT NULL
);


--
-- Name: _StudentToTrainingCourse; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_StudentToTrainingCourse" (
    "A" character varying(10) NOT NULL,
    "B" character varying(10) NOT NULL
);


--
-- Name: _StudentToTuv; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."_StudentToTuv" (
    "A" character varying(10) NOT NULL,
    "B" character varying(50) NOT NULL
);


--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


--
-- Name: Invoice invoice_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Invoice" ALTER COLUMN invoice_number SET DEFAULT nextval('public."Invoice_invoice_number_seq"'::regclass);


--
-- Data for Name: AuditLog; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."AuditLog" (id, entity, entity_id, action, old_value, "newValue", user_id, "timestamp", deleted_at, archived_at) FROM stdin;
\.


--
-- Data for Name: Availability; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Availability" (id, day, from_time, till_time, created_at, deleted_at, instructor_id, user_id, is_available) FROM stdin;
822ae0f2-a445-424b-a383-9c964debd062	Samstag	08:00	16:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	f
87998e2c-eaa1-45ba-a7bd-7474f8c56215	Sonntag	08:00	16:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	f
cb6daa35-55b1-4887-91ba-159a21d752c8	Dienstag	08:00	16:00	2025-01-11 19:48:37.248	\N	9396757055	7590587935	t
dc4cd69d-513a-4e21-a78e-21954a9fe008	Mittwoch	08:00	16:00	2025-01-11 19:48:37.248	\N	9396757055	7590587935	t
af5a00e3-a64a-4fc9-9116-142432aa0fe5	Samstag	08:00	12:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	f
7062659d-2f65-48b8-b6af-4dbba3917365	Montag	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	t
0b528539-6c9a-4df5-8eb0-cb879dc3adea	Dienstag	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	t
8449ba09-83a5-49d0-a0bb-c2dc5476ee05	Donnerstag	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	t
8307bdd7-0bb7-44ac-b29d-4ff98d7bd399	Dienstag	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	t
51a2dbfc-62d9-4d3b-8dfc-865ab9bb8cca	Mittwoch	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	t
8209cd5d-a74a-41f6-b6a8-27b242135f63	Donnerstag	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	t
2cb73f52-8565-402c-8b85-85a8b3b2ab8c	Sonntag	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	f
54365504-e64f-4966-9d7a-1662a064ce57	Montag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	t
40d63da9-3ff3-41cb-b17d-e43e58394cd8	Dienstag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	t
f2ca171c-39f9-4990-b996-47cc566d9b67	Donnerstag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	t
43dda830-4f71-45c4-975c-524c95862442	Freitag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	t
c028c5c4-a415-4674-9c36-265085260ce1	Sonntag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	f
11b38b21-cd03-4731-86ec-04230ac7f85b	Samstag	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	f
fd91f947-9745-40ad-9c55-1815a9ad4008	Sonntag	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	f
c19b591f-cd5f-41b6-aae7-e536b4aa4ec7	Mittwoch	08:00	16:30	2025-01-25 22:07:22.958	\N	5947081708	7590587935	t
c3640e93-6048-4fd0-bb24-2f3a4eb22619	Montag	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	t
d5fcb502-cbfe-48db-8d83-ffa145e64cd3	Freitag	08:00	16:00	2025-01-11 19:49:54.112	\N	9396757055	7590587935	t
31bfb001-d5bc-4c09-a88a-fa6971424db2	Freitag	08:00	14:00	2025-01-25 22:07:22.958	\N	5947081708	7590587935	t
b8d4d2ed-3ba3-4371-ad54-021b97ff5e11	Mittwoch	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	t
f331e0ce-853e-4652-90fb-ab18565cf441	Samstag	08:00	17:00	2025-01-25 22:12:53.932	\N	9268107676	7590587935	f
669d7c02-cb3e-4ff9-958c-d3b973af3afe	Freitag	08:00	16:30	2025-01-25 22:09:59.293	\N	7594311379	7590587935	t
72d4f9cb-0a6e-47b1-b126-bd93ec4f05b8	Montag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	t
e96b6988-06b2-44b2-91a0-dae8b167ddd3	Dienstag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	t
e1fcfc2f-a48f-4f2d-b1e1-11229328117c	Mittwoch	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	t
9f301063-e33a-4aeb-8c46-11f77b21e374	Donnerstag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	t
aa772011-da53-4270-a64d-5c8581d32f0c	Freitag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	t
20a71c93-c0b6-4c0e-8d42-05dc46c308e1	Samstag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	f
a68d0290-3f97-4b59-9129-33eda07b807b	Sonntag	08:00	16:30	2025-01-30 22:06:29.074	\N	4691367592	\N	f
f4b24167-62ca-4934-99f6-d9e419df7387	Montag	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	t
90b602d4-dc94-48ac-abe2-d8092a8d22c1	Dienstag	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	t
60692113-89c0-42af-b053-93fd27e5c1d0	Mittwoch	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	t
04262c88-48a1-4f39-abd5-4516b5f9da0a	Donnerstag	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	t
60eb9747-5f2f-4a1f-81b4-8278d514db41	Freitag	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	t
91e4821f-1142-40ed-833e-83b85a5b77db	Sonntag	08:00	16:30	2025-02-01 14:58:36.495	\N	8864917582	\N	f
132e9136-e6c7-4a87-8c2b-1d6ce55f5921	Samstag	08:00	16:30	2025-01-11 19:49:54.112	\N	9396757055	7590587935	f
19aac438-eebc-40fb-912b-3adab7fa26fd	Montag	08:00	17:00	2025-01-11 19:47:51.76	\N	9396757055	7590587935	t
961d8034-c2be-4b3f-8358-58a5dc3f2461	Donnerstag	08:00	15:00	2025-01-11 19:48:56.513	\N	9396757055	7590587935	t
7c294c9f-29d0-4187-9455-f600e536a57f	Sonntag	15:00	14:00	2025-01-11 19:49:54.112	\N	9396757055	7590587935	f
7e0b380a-cc25-414e-9851-85db4b5dcf9b	Samstag	09:00	14:00	2025-02-01 14:58:36.495	\N	8864917582	\N	t
25dc7871-30f0-4d1d-902b-6c8e18aeed29	Montag	08:00	17:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	t
0744c9b7-978d-4a20-a323-7ba48a783034	Dienstag	08:00	17:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	t
960b583a-3163-44fd-9e0a-8150c05674ac	Mittwoch	08:00	17:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	t
43466165-c64f-4d6b-a668-8f7046563c45	Donnerstag	08:00	17:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	t
7ef990e3-090c-4399-8c5f-b68ebdfb1130	Freitag	08:00	17:00	2025-01-25 22:05:07.529	\N	0938560913	7590587935	t
\.


--
-- Data for Name: Benefactor; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Benefactor" (id, address, city, postcode, telephone, email, info, created_at, deleted_at, archived_at, additional_address, balance, branch_id, name, payment_method_id, telephone_office, status, paid, total) FROM stdin;
7250586867	An der B91 /Bau 9106 (Infraleuna)	Leuna	06237	49491761044220	oliver.schuenemann@hoyer-group.com	z. HD. Hr. Schünemann	2024-11-12 19:22:24.226	\N	\N	Local Transport Manager Region Ost 2	0.00	ONjwMbHrkcvRRIghJopB	Hoyer Mineralöl-Logistik GmbH	552047667678217090249727432225		Aktiv	0.00	0.00
4809139559	Strasse 2	Armstadt	32384	4923435352	testmail@email.com	Following the recommended configuration, environments, and server specifications that need to be met before you proceed with installation or deployment on your server to receive support	2025-02-05 18:20:10.213	2025-02-05 19:27:06	2025-02-05 19:27:01	\N	0.00	ONjwMbHrkcvRRIghJopB	Test	552047667678217090249727432225	49365767	Archiviert	0.00	0.00
2614767938	Am Alten Tagebau 3	Steigra	06268	490344612605	eckner@beb-web.de		2024-11-12 19:19:16.235	\N	\N	z.Hd. Frau Eckner	0.00	ONjwMbHrkcvRRIghJopB	BEB Burgenland Ersatzbrennstoff GmbH	552047667678217090249727432225		Aktiv	0.00	0.00
6413460909	An Der Flurscheide 12	Erfurt	99098	4903614211860	antje.seyfarth@friedrichundsohn.de		2024-11-12 19:21:10.661	\N	\N	Frau Seyfarth	0.00	ONjwMbHrkcvRRIghJopB	Friedrich und Sohn	552047667678217090249727432225	49	Aktiv	0.00	0.00
5798571863	Rettgenstedter Straße 14	Ostramondra	99636	490363785947	grixa-transporte@web.de		2024-11-12 19:23:49.796	\N	\N	\N	0.00	ONjwMbHrkcvRRIghJopB	Transportunternehmen Grixa	552047667678217090249727432225	49	Aktiv	0.00	0.00
3556397069	Address 32	Erfurt	33922	49123353523	test@email.com	Just a small bit of info regarding the students.	2025-02-02 11:04:24.903	2025-02-02 12:32:19	\N	\N	0.00	bnZnmzeFVOydYgnNaXxt	Test Firma GmbH	121195814431656564101234567890		Aktiv	0.00	0.00
6966573671	James Str. 23	Berlin	99320	49323435234	support@kingstine.com	RizzUI - A Modern, Minimal, TailwindCSS-based React Open Source UI Library. Intuitively crafted, easy-to-customize components for seamless integration with React application.	2025-02-02 12:34:24.547	2025-02-02 13:35:38	2025-02-02 13:35:26	\N	0.00	ACGNAHTmqzhajFVtiSpS	Kingstine GmbH	659609989629131952450642248245		Archiviert	0.00	0.00
6605841196	Mittelhäuser Str. 70,	Erfurt	99089	490361710146	service@ba-fahrschule.de		2024-11-12 20:29:32.704	\N	\N		0.00	sFefEiKPwTXzjFwNcxBd	BA Fahrschule EF	659609989629131952450642248245		Aktiv	0.00	0.00
\.


--
-- Data for Name: Branch; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Branch" (id, name, address, city, postcode, country, created_at, deleted_at, archived_at, is_active) FROM stdin;
ONjwMbHrkcvRRIghJopB	Schlossvipach Niederlassung	 Lange Str. 20	Schloßvippach	99195	Deutschland	2024-03-08 06:51:09.352	\N	\N	t
ACGNAHTmqzhajFVtiSpS	Bad Frankenhausen Niederlassung	Klosterstraße 14	Bad Frankenhausen	06567	Deutschland	2024-03-21 18:31:59.37	\N	\N	t
sFefEiKPwTXzjFwNcxBd	Erfurt Niederlassung	Stotternheimer Str. 70	Erfurt	99098	Deutschland	2024-03-08 06:47:13.584	\N	\N	t
bnZnmzeFVOydYgnNaXxt	Artern Niederlassung	Kachstedter Straße 4	Artern	406556	Deutschland	2024-03-21 18:30:46.313	\N	\N	t
FhWKXaKkzOCxygDdaxiF	Sömmerda	Weissenseerstraße 52	Großbrembach	99610	Deutschland	2024-04-13 12:51:15.209	\N	\N	t
\.


--
-- Data for Name: Class; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Class" (id, name, description, created_at, deleted_at, archived_at, category, is_active) FROM stdin;
DzIHcRqtrVQVbowfafzb	A2		2024-03-08 06:56:28.772	\N	\N	Motorrad	t
uriYLiQZMKXZwAxBsPqs	BF17		2024-03-08 06:59:56.477	\N	\N	PKW	t
aizFtKfywQakZhLyjYXp	BE		2024-03-08 07:00:23.037	\N	\N	PKW	t
NGPoxFwYoVrCAkswtKuk	C1		2024-03-08 07:00:42.575	\N	\N	LKW	t
qQKIOamjkkuzINnFGKEw	C1E		2024-03-08 07:00:59.61	\N	\N	LKW	t
jEuREKMZHhSHsurOyFHf	CE		2024-03-08 07:01:18.809	\N	\N	LKW	t
oSVgGrMEKvwYZpHIeIpl	C		2024-03-08 07:01:25.061	\N	\N	LKW	t
LnAJRbvFQNdyoEWANDxn	D1		2024-03-08 07:01:46.735	\N	\N	Bus	t
jXUHGKqGQbEGbFNumZPC	DE		2024-03-08 07:02:20.495	\N	\N	Bus	t
loUOifuCINHbxiCkffgN	D1E		2024-03-08 07:02:32.858	\N	\N	Bus	t
oXnbPdcRKwIKSDMmvhrT	D		2024-03-08 07:02:39.366	\N	\N	Bus	t
zOebiOcrjWOtHVgYfjeQ	T		2024-03-08 07:03:18.239	\N	\N	Traktor	t
APUZllZTmcDZwiLXaBMl	B196		2024-03-31 21:07:44.186	\N	\N	Motorrad	t
yspFWqpQziuigbyNZAzZ	MO		2024-03-31 21:07:57.815	\N	\N	Motorrad	t
NXLWzFHVSidWvPerrsPb	BA		2024-03-31 21:08:23.34	\N	\N	PKW	t
fHUiizpVJAmblMMGmTtg	B96		2024-03-31 21:08:33.458	\N	\N	PKW	t
BvZvSNKaywLDnLEqyKNA	B197		2024-03-31 21:08:54.194	\N	\N	PKW	t
aGzceORBOdRXgGcPYeXw	GQC		2024-03-31 21:09:21.529	\N	\N	LKW	t
fTTLICcFHDXzTWaAUycm	GWD		2024-03-31 21:09:43.826	\N	\N	Bus	t
vIsYFXvwzvdLaEStWjHD	ASF		2024-03-31 21:09:57.985	\N	\N	Seminar	t
KOoYglJbPMLmhZgbOwFD	EH		2024-03-31 21:10:13.278	\N	\N	Seminar	t
QavGPoqwwTAGOlwxEsDN	FES		2024-03-31 21:10:25.609	\N	\N	Seminar	t
giSYSRyXvswfIhSKZGBr	MPU		2024-03-31 21:11:11.062	\N	\N	Seminar	t
pJdddSIAKWrMtOWjiAde	BOTE		2024-03-31 21:11:49.483	\N	\N	Seminar	t
uuGILbBKflsYjYIgVmVn	SRC		2024-03-31 21:17:37.846	\N	\N	Qualifikation	f
UkOXXlDbrtOUCwQjnWJt	STAP.		2024-03-31 21:13:55.037	\N	\N	Qualifikation	f
GuWvNeQCRFGjgatLDQPs	PERFI		2024-03-31 21:13:42.692	\N	\N	Qualifikation	f
YXBiwFvADGbsVqDAuuXu	LASI.		2024-03-31 21:13:13.245	\N	\N	Qualifikation	f
BUdqyIFkFjyFDNZbfotJ	LADE		2024-03-31 21:12:56.461	\N	\N	Qualifikation	f
maqErZrJVpFSYdDpNdDg	HUBA.		2024-03-31 21:12:36.888	\N	\N	Qualifikation	f
aXVRNUeVlsKhwAuzUuFj	ERDB.		2024-03-31 21:12:23.215	\N	\N	Qualifikation	f
OxNjXjcQLvGZxqfzmyfW	ECO		2024-03-31 21:12:05.648	\N	\N	Qualifikation	f
adKBCqNObnhwAmyqSixB	ADR		2024-03-31 21:11:41.644	\N	\N	Qualifikation	f
oVrfFIcaWXePgeGMABLy	D-A2		2024-03-31 21:19:04.311	\N	\N	Drohne	f
lFAahMrJgJiNjdxUYmVY	D-A1/A3		2024-03-31 21:18:45.009	\N	\N	Drohne	f
bcpFUiUdQIMfGPPecNQf	L		2024-03-08 07:03:01.109	\N	\N	Traktor	t
qSvSxfGKQfKfguwUHavm	UBI		2024-03-31 21:17:50.79	\N	\N	Boot	f
atMmhNZAloBLsodEmfgd	S		2024-03-31 21:19:14.881	\N	\N	Sonstiges	f
ZjQjfoJklJjwWNmRUmwG	SON		2024-03-31 21:19:26.425	\N	\N	Sonstiges	f
JYLgAKxmslaNXTKNhVlt	B	B Klasse	2024-03-08 06:59:41.234	\N	\N	PKW	t
nfUpxxXbHDnDuOmoEgTq	SBF-B		2024-03-31 21:14:45.906	\N	\N	Boot	f
NsCVorLYIDQwWhFHIiCh	AM		2024-03-08 06:55:52.243	\N	\N	Motorrad	t
EeHKtQtcABshshPkOyHP	SBFS		2024-03-31 21:16:47.043	\N	\N	Boot	f
beIhaTabaUhLfPvpEkHI	A		2024-03-08 06:56:49.137	\N	\N	Motorrad	t
rWenvVSFgXRNyyDwZQNq	LRC		2024-03-31 21:14:29.915	\N	\N	Boot	f
jBFFwdNJbYMCeGkUNSeL	A1		2024-03-08 06:56:19.449	\N	\N	Motorrad	t
iOMlUdBsJWXPHJXUtfZR	BSP		2024-03-31 21:14:11.512	\N	\N	Boot	f
\.


--
-- Data for Name: DrivingInstructor; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."DrivingInstructor" (id, first_name, last_name, middle_name, gender, birthday, email, telephone, address, city, postcode, training_classes, active_since, active_till, also_active_at, password, created_at, deleted_at, archived_at, status, country, salutation, additional_info, image_id, "branch_Id") FROM stdin;
0938560913	Andre	Wollersheim	D.	Männlich	1978-09-05	a.wollersheim@ba-bildungsakademie.de	49727963523	Mittelhäuser Str. 70	Erfurt	99382	{C1,D,D-A1/A3,D-A2}	2022-01-07 23:00:00	\N	null	\N	2024-10-02 17:59:46.226	\N	\N	Aktiv	Deutschland	Herr	<p><br></p>	9d1e4011-bc37-4c60-85e2-601975c4f864	sFefEiKPwTXzjFwNcxBd
9268107676	Daniel	Koch		Männlich	1989-11-23	daniel.koch@ba-bildungsakademie.de	491757829499	Schloßplatz 6	Bad Frankenhausen	06567	{B,BF17,BE,BA,B96,B197}	2024-10-07 13:58:30.437	\N	\N	\N	2024-10-07 13:58:30.437	\N	\N	Aktiv	Deutschland	Herr		24618a23-9f30-4932-84ca-43eb1af70a6b	ONjwMbHrkcvRRIghJopB
5947081708	Andreas	Trafoier		Männlich	1960-01-03	a.trafoier@ba-bildungsakademie.de	491605205322	Am Goldacker 4	Erfurt	99098	{AM,A1,A2,A,B,BF17,BE,C1,C1E,CE,C,B196,MO,BA,B96,B197}	2024-10-07 13:31:33.901	\N	\N	\N	2024-10-07 13:31:33.901	\N	\N	Aktiv	Deutschland	Herr	<p><br></p>	6c98b41e-4a79-4703-91c6-5d95f35f8574	sFefEiKPwTXzjFwNcxBd
9396757055	Peter	Meinhardt	Claus	Männlich	1973-01-27	xxxert@ba-bildungsakademie.de	4915123431247	Clausewitzstrasse 42	Erfurt	99099	{B,BE,BA,B96,B197}	2024-10-06 18:52:00.799	\N	\N	\N	2024-10-06 18:52:00.799	\N	\N	Aktiv	Deutschland	Herr		d16e6a43-611d-46a3-8922-0d4947baa848	FhWKXaKkzOCxygDdaxiF
7594311379	David	Methe		Männlich	1981-12-24	david.methe@ba-bildungsakademie.de	4915123436000	Im Frienstedter Felde 3	Erfurt	99092	{B,B96,B197}	2024-10-07 14:02:03.152	\N	\N	\N	2024-10-07 14:02:03.152	\N	\N	Aktiv	Deutschland	Herr		bbaa98d9-2fa6-469f-a03e-adab0e05762e	bnZnmzeFVOydYgnNaXxt
8864917582	dsdfdsaf	sfdsafsdf	dsfdsfs	Männlich	2001-02-07	sfdsf@ba-bildungsakademie.de	492335626234	sdfaldsfkjdsfsd 3	dsfdsfefef	99210	{AM,A1,A2,C1E,CE,C}	2025-02-01 14:58:36.495	\N	\N	\N	2025-02-01 14:58:36.495	2025-02-01 15:56:53.803	2025-02-01 15:56:42.989	Archiviert	Deutschland	Herr		e7600180-53a4-4e70-9986-92364409c713	bnZnmzeFVOydYgnNaXxt
4691367592	Test	JustTest		Männlich	2007-01-17	test@gmail.com	4924348592	sondersh	Erfurt	99321	{AM,A1,A2,A,B,CE,C,B196}	2025-01-30 22:06:29.074	\N	\N	\N	2025-01-30 22:06:29.074	2025-02-01 15:54:50.604	2025-02-01 15:54:28.437	Archiviert	Deutschland	Herr		64928e8f-0100-4711-8844-1c314cff0005	sFefEiKPwTXzjFwNcxBd
\.


--
-- Data for Name: Image; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Image" (file_name, file_type, file_size, created_at, deleted_at, archived_at, url, app_url, file_hash, id) FROM stdin;
avatar-03.webp	image/webp	26704	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeikRe23gBQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAY	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeikRe23gBQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAY	e0d8b5c8f0a419d7b77efd40dea76f3b	9d1e4011-bc37-4c60-85e2-601975c4f864
avatar-06.webp	image/webp	21754	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeiM4TST3NFtDaVedyJ89YlkrxB4j6UPWHR5OTC	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiM4TST3NFtDaVedyJ89YlkrxB4j6UPWHR5OTC	5436f5bd241992b46c7edb5455dbb6bb	24618a23-9f30-4932-84ca-43eb1af70a6b
avatar-05.webp	image/webp	15952	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeiAmlTfPM83mQzEBKDpT6XNct0xf4qynbHsO9d	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiAmlTfPM83mQzEBKDpT6XNct0xf4qynbHsO9d	45b89bab1d6c994c3d7520e4c5ef4b96	6c98b41e-4a79-4703-91c6-5d95f35f8574
avatar-02.webp	image/webp	25960	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeiGULzqwxZAqtvO7RBkKHML5nFrbaXU863eflV	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiGULzqwxZAqtvO7RBkKHML5nFrbaXU863eflV	59b219d00d8f949cf2f4b9ef426a572b	d16e6a43-611d-46a3-8922-0d4947baa848
avatar-01.webp	image/webp	21358	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeic9sAGQomtMvQ5xXP04BYV6NhIOb9W2ZTRn18	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeic9sAGQomtMvQ5xXP04BYV6NhIOb9W2ZTRn18	27ed5cce6b0f9e5f34cc2f43554e72af	7f0bdba2-407d-4b8e-a846-ab41e92669e1
avatar-04.webp	image/webp	25220	2024-11-25 23:50:28.879	\N	\N	https://utfs.io/f/97oN1KjUlLeiaKj64LZ9KYEC01iyFTJAr42g6zLuqvfQSWxX	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiaKj64LZ9KYEC01iyFTJAr42g6zLuqvfQSWxX	1dad985ff8fce6a16f563456365afcf7	bbaa98d9-2fa6-469f-a03e-adab0e05762e
avatar-07.webp	image/webp	17648	2024-11-25 23:50:28.921	\N	\N	https://utfs.io/f/97oN1KjUlLei78Z8v4BJ0lQhUXjzcWnpfSNkE74Yb65ys8DG	https://utfs.io/a/dxopyq7klj/97oN1KjUlLei78Z8v4BJ0lQhUXjzcWnpfSNkE74Yb65ys8DG	3bc7df5b05a8cec86fa3369899936c9d	e7600180-53a4-4e70-9986-92364409c713
avatar-10.webp	image/webp	39508	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeiksuiVzQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAYM	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiksuiVzQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAYM	eb44a0d57489acf2dbc0cfa0020d042d	460ee5a1-7f7c-4da9-a491-cf68ac6c4025
avatar-08.webp	image/webp	23284	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeiihsKYzyvCQuhW1A8kUxe9twDnfVFBGN7632Y	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiihsKYzyvCQuhW1A8kUxe9twDnfVFBGN7632Y	d5b2afb4b61beb8b04234ac38d68dc80	9f20cc5a-ee3b-41d3-b6a3-ee5f7a501cb2
avatar-12.webp	image/webp	31902	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeiPp5AxabcDwxCbF4LMXWuqc2Yjsg0vIA5Zfie	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiPp5AxabcDwxCbF4LMXWuqc2Yjsg0vIA5Zfie	7246eb06832ccf614fc845fa67c4a6c4	c9a792ae-c8ed-47bc-8f01-d98dbc41d5aa
avatar-13.webp	image/webp	23530	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeicUfCf8omtMvQ5xXP04BYV6NhIOb9W2ZTRn18	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeicUfCf8omtMvQ5xXP04BYV6NhIOb9W2ZTRn18	a738c62d8eb41508c45c0fc3bf133178	e828a16c-1f6c-4719-8fcd-7cb03fd9170c
avatar-11.webp	image/webp	43752	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeiixVMFRyvCQuhW1A8kUxe9twDnfVFBGN7632Y	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiixVMFRyvCQuhW1A8kUxe9twDnfVFBGN7632Y	9b42acd75e4c29d6fef677a04216d5d0	49e7cc08-dd78-4486-9908-de7efc773b41
avatar-09.webp	image/webp	19778	2024-11-25 23:50:28.982	\N	\N	https://utfs.io/f/97oN1KjUlLeiM82zM6NFtDaVedyJ89YlkrxB4j6UPWHR5OTC	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiM82zM6NFtDaVedyJ89YlkrxB4j6UPWHR5OTC	5d58559e0f3c078b8b98c4a899a47924	64928e8f-0100-4711-8844-1c314cff0005
avatar-14.webp	image/webp	18972	2024-11-25 23:50:29.029	\N	\N	https://utfs.io/f/97oN1KjUlLeiqkXsSoT1MBbh3k0j9cpoTz7sLnvI6VfYrGxd	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiqkXsSoT1MBbh3k0j9cpoTz7sLnvI6VfYrGxd	f53744ab70b97015e008af92f22a72f3	904eb7f1-29bc-49fc-950c-780efeaf32b2
avatar-15.webp	image/webp	36200	2024-11-25 23:50:29.029	\N	\N	https://utfs.io/f/97oN1KjUlLeikRhzNZyQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAY	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeikRhzNZyQ1KBcJl8o9vLSXQ3Dp0b5zEFfgmAY	896343581f2cbbe15edbdcc61e0a1d85	8d6abbc3-0a83-430d-8f82-33b530eca03b
 huhjk.jpeg	image/jpeg	309870	2024-12-18 22:06:44.825	\N	\N	https://utfs.io/f/97oN1KjUlLeiWFqCzZshTiBxHXoSPVNU9aeIYcZE01JL2d3u	https://utfs.io/a/dxopyq7klj/97oN1KjUlLeiWFqCzZshTiBxHXoSPVNU9aeIYcZE01JL2d3u	293270df8ec6be8c07f5246d26613fea	0ace2374-d652-4b7f-a862-5264153d03e3
\.


--
-- Data for Name: Invoice; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Invoice" (id, issue_date, due_date, student_id, created_at, deleted_at, status, archived_at, invoice_number) FROM stdin;
\.


--
-- Data for Name: Order; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Order" (id, order_number, total_price, order_date, shipping_info, payment_info, status, deleted_at, student_id, created_at, archived_at) FROM stdin;
\.


--
-- Data for Name: PasswordResetToken; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PasswordResetToken" (id, user_id, token, created_at, is_used, archived_at) FROM stdin;
\.


--
-- Data for Name: Permission; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Permission" (id, name, deleted_at, archived_at) FROM stdin;
\.


--
-- Data for Name: PriceList; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PriceList" (name, created_at, deleted_at, archived_at, is_standard, id) FROM stdin;
Maßname	2024-11-02 13:22:34.348	\N	\N	f	ced7e28b-b213-4443-b118-fe8c651617ec
09/23	2024-11-02 06:38:57.719	\N	\N	t	c823d7e1-c0df-45a0-899c-9d542a8a26bb
alt	2024-11-02 15:16:14.844	\N	\N	f	509dcca7-086f-48e3-8669-a087e73ca5bf
Modul 95 (Intern)	2024-11-02 15:56:11.335	\N	\N	f	a92fb7ac-5d0f-43e7-be86-5f62c2e03a14
Dekra Akademie	2024-11-02 15:16:56.336	\N	\N	f	df7050dd-dcdd-4ed1-92cb-ff32654ec1d0
Module 95	2024-11-02 15:15:41.713	\N	\N	f	efd7f0a4-d953-4208-8a6f-35b30b85e33d
\.


--
-- Data for Name: PriceListEntryType; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PriceListEntryType" (name, description, created_at, archived_at, deleted_at, id) FROM stdin;
Grundbetrag	Basisgebühr für Dienstleistungen.	2024-11-02 22:40:06.245	\N	\N	5ce1be01-5031-46b6-a3f2-8cbaf613b013
Grundbetrag Erweiterung	Erweiterung der Basisgebühr.	2024-11-02 22:40:06.247	\N	\N	d81142d3-67d6-4997-a09d-9fb28d3282bd
Grundbetrag Umschreibung	Umschreibung der Basisgebühr.	2024-11-02 22:40:06.248	\N	\N	9b15008c-594f-4175-bcf0-80c2cfd34d41
Grundbetrag Aufstieg	Aufstiegsgebühr von der Basis.	2024-11-02 22:40:06.248	\N	\N	79b80f88-2a5b-4165-9ba5-996f85688784
Grundbetrag Wiedererteilung	Neuausstellung der Basisgebühr.	2024-11-02 22:40:06.249	\N	\N	b4431fe0-eb6d-4b88-bcb2-26911c424ba9
Grundfahraufgabe	Gebühr für die Grundfahraufgabe.	2024-11-02 22:40:06.249	\N	\N	612e226d-f386-4594-b00e-a4ab7e62a999
Übungsfahrt	Gebühr für die Übungsfahrt.	2024-11-02 22:40:06.25	\N	\N	16ba84a2-4f15-47c9-a947-04208a019aea
Übungsfahrt Typ 1	Gebühr für Übungsfahrt Typ 1.	2024-11-02 22:40:06.25	\N	\N	619b541b-a6a7-4e92-b240-011a12988393
Übungsfahrt Typ 2	Gebühr für Übungsfahrt Typ 2.	2024-11-02 22:40:06.25	\N	\N	aae87b8b-2a00-4c78-8aed-fc3b84c806ae
Überlandfahrt	Gebühr für die Überlandfahrt.	2024-11-02 22:40:06.251	\N	\N	181247a5-972c-4ddc-b25d-294d6cc6b651
Autobahnfahrt	Gebühr für die Autobahnfahrt.	2024-11-02 22:40:06.251	\N	\N	9fd6e3ec-b1d4-4678-8105-22c287ea4db1
Beleuchtungsfahrt	Gebühr für die Beleuchtungsfahrt.	2024-11-02 22:40:06.251	\N	\N	650575ab-f802-4603-930b-e90db583f0c8
Prüfungsfahrt	Gebühr für die Prüfungsfahrt.	2024-11-02 22:40:06.251	\N	\N	ca24e5e2-0fc6-4b8b-9254-446d5317a11b
Testfahrt	Gebühr für die Testfahrt.	2024-11-02 22:40:06.252	\N	\N	3bda07e9-371d-4c01-8a72-ab0fbc8c14fc
Praktische Übung	Gebühr für die praktische Übung.	2024-11-02 22:40:06.252	\N	\N	79e58477-a313-415e-8d79-7f1828a05133
Beobachtungsfahrt	Gebühr für die Beobachtungsfahrt.	2024-11-02 22:40:06.252	\N	\N	8bc4e5c4-a0f3-4547-bbd1-fbe7c332f9ae
Sonstige/Fehlstunde	Sonstige Gebühr oder Fehlstunde.	2024-11-02 22:40:06.252	\N	\N	2e0fd8da-8c5f-4a1d-a02e-44217822af1b
Unterweisung	Gebühr für die Unterweisung.	2024-11-02 22:40:06.253	\N	\N	91341737-fcbd-4e7e-ac1e-530e48ba9d52
Simulatorstunde	Gebühr für eine Simulatorstunde.	2024-11-02 22:40:06.253	\N	\N	2eaae5c0-a321-4983-9636-fb1fd4c4bcbc
Theoretische Prüfung	Gebühr für die theoretische Prüfung.	2024-11-02 22:40:06.253	\N	\N	0bd8900b-cbe7-4372-88c4-293a5d3296d9
Praktische Prüfung	Gebühr für die praktische Prüfung.	2024-11-02 22:40:06.254	\N	\N	59a653dc-3fdd-42cf-92a0-d40b16a48f03
Retourgebühr Bank	Gebühr für Rücküberweisungen von der Bank.	2024-11-02 22:40:06.254	\N	\N	4b200237-ced7-47dc-83fd-101ef0a3ce0c
TÜV Gebühr Theorie	Gebühr für die theoretische TÜV-Prüfung.	2024-11-02 22:40:06.254	\N	\N	abb8949a-aa25-4130-a9a2-f6162eaecf33
TÜV Gebühr Praxis	Gebühr für die praktische TÜV-Prüfung.	2024-11-02 22:40:06.254	\N	\N	c4c3bbe8-185f-4787-8300-303a9ee499d9
Sonstige Kosten	Sonstige Kosten, die mit der Dienstleistung verbunden sind.	2024-11-02 22:40:06.255	\N	\N	1c479178-0b54-4653-92ea-6088b325cd6c
Lehrmaterial	Basisgebühr für Lehrmaterialien.	2024-11-02 22:40:06.249	\N	\N	8459a4ca-71d8-4d5e-a291-8ed8f6be9f0f
\.


--
-- Data for Name: PriceListItem; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PriceListItem" (id, description, main_class_price, additional_class_price, upgrade_price, status, archived_at, deleted_at, created_at, price_list_id, tax_rate_id, entry_type_id, class_id, print_contract) FROM stdin;
0bf8b5c0-fc49-4550-adff-ba35936cd92c	Grundbetrag	200	0	0	Aktiv	\N	\N	2024-11-03 17:27:34.798	c823d7e1-c0df-45a0-899c-9d542a8a26bb	10efb6af-1019-44f5-916a-2d2c0923f728	5ce1be01-5031-46b6-a3f2-8cbaf613b013	JYLgAKxmslaNXTKNhVlt	t
cf7eee5e-f875-4491-8f05-742aaa88d90e	Grundfahraufgabe	65	0	0	Aktiv	\N	\N	2024-11-03 17:30:22.75	c823d7e1-c0df-45a0-899c-9d542a8a26bb	10efb6af-1019-44f5-916a-2d2c0923f728	612e226d-f386-4594-b00e-a4ab7e62a999	JYLgAKxmslaNXTKNhVlt	t
3e0f4d08-ed10-4361-8179-a6cafd228e33	Autobahnfahrt	80	0	0	Aktiv	\N	\N	2024-11-04 22:44:34.185	c823d7e1-c0df-45a0-899c-9d542a8a26bb	10efb6af-1019-44f5-916a-2d2c0923f728	9fd6e3ec-b1d4-4678-8105-22c287ea4db1	beIhaTabaUhLfPvpEkHI	t
d1bd1066-d2b3-405e-a5c1-00b2a9de39d3	Autobahnfahrt	80	0	0	Aktiv	\N	\N	2024-11-02 23:15:04.188	c823d7e1-c0df-45a0-899c-9d542a8a26bb	10efb6af-1019-44f5-916a-2d2c0923f728	9fd6e3ec-b1d4-4678-8105-22c287ea4db1	JYLgAKxmslaNXTKNhVlt	t
e526cccc-98fb-401e-8320-7e446311b0df	DEKRA-Gebühr Praxis Prüfung	162.67	0	0	Aktiv	\N	\N	2024-11-04 22:48:58.861	c823d7e1-c0df-45a0-899c-9d542a8a26bb	6d640602-80a7-4e89-a260-7b2f0aaca001	c4c3bbe8-185f-4787-8300-303a9ee499d9	beIhaTabaUhLfPvpEkHI	t
5faccdf1-133d-429c-8023-a4f66f971a47	App	50	0	0	Aktiv	\N	\N	2024-11-04 22:38:31.105	c823d7e1-c0df-45a0-899c-9d542a8a26bb	ed964cdf-0073-453b-92ae-06478abc1586	8459a4ca-71d8-4d5e-a291-8ed8f6be9f0f	beIhaTabaUhLfPvpEkHI	t
\.


--
-- Data for Name: Role; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Role" (id, name, deleted_at, archived_at) FROM stdin;
\.


--
-- Data for Name: RolePermission; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."RolePermission" (role_id, permission_id, deleted_at, id, archived_at) FROM stdin;
\.


--
-- Data for Name: Student; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Student" (id, first_name, last_name, middle_name, gender, birthday, email, telephone, address, city, postcode, registered_at, salutation, issue_type, language, citizenship, visual_aid, deleted_at, created_at, application_date, archived_at, extra_personal_info, extra_training_info, place_of_birth, return_number, test_center, title, balance, paid, country, expiration_date, total, branch_id, registration_date, status, price_list_id, image_id) FROM stdin;
7552060043	asfdsfa	dsafdsf	afdsf	Männlich	2009-12-02T23:00:00.000Z	sdsdf@gmail.com	4923262346	Goethestraße 2	Leimbach	36433	2024-12-13 22:29:08.259	Herr	Ersterteilung	Französisch	Algerien	t	2024-12-13 22:29:31.062	2024-12-13 22:29:08.259	2024-12-11 23:00:00	\N			fdsfdsf	56344523		Dr.	0.00	0.00	Deutschland	\N	0.00	bnZnmzeFVOydYgnNaXxt	2024-12-13 22:27:04.974	Aktiv	509dcca7-086f-48e3-8669-a087e73ca5bf	\N
7076300391	sdafdsfas	asfdsf	sdfdsfsdfds	Männlich	2009-12-09T23:00:00.000Z	sadsfsaadf@gmail.com	4932342324	Jakobsweg 4	Erfurt	99094	2024-12-15 17:44:21.567	Herr	Erweiterung	Dänisch	Åland	f	2024-12-15 17:50:19.718	2024-12-15 17:44:21.567	2024-12-03 23:00:00	\N			dfdsfasdf				0.00	0.00	Deutschland	\N	0.00	ACGNAHTmqzhajFVtiSpS	2024-12-15 17:16:33.956	Aktiv	509dcca7-086f-48e3-8669-a087e73ca5bf	\N
0435116988	sdafdsfas	asfdsf	asfdsafsd	Männlich	2009-12-09T23:00:00.000Z	sadsfsa@gmail.com	4932342324	Jakobsweg 4	Erfurt	99094	2024-12-15 17:17:57.459	Herr	Erweiterung	Dänisch	Åland	f	2024-12-15 18:48:22.524	2024-12-15 17:17:57.459	2024-12-03 23:00:00	\N			dfdsfasdf				0.00	0.00	Deutschland	\N	0.00	ACGNAHTmqzhajFVtiSpS	2024-12-15 17:16:33.956	Aktiv	509dcca7-086f-48e3-8669-a087e73ca5bf	\N
0341527678	Malisa	Wirtz	Alina	Weiblich	2001-03-07T23:00:00.000Z	malisawirtz@gmail.com	492343423421	Paulistraße 2	Köln	50933	2025-03-20 19:53:35.818	Frau	Ersterteilung	Deutsch	Deutschland	t	2025-03-21 18:06:28.734	2025-03-20 19:53:35.818	2025-03-05 23:00:00	\N			Bremen				0.00	0.00	Deutschland	\N	0.00	sFefEiKPwTXzjFwNcxBd	2025-03-20 19:48:27.95	Aktiv	c823d7e1-c0df-45a0-899c-9d542a8a26bb	\N
3732147651	Kingsley	Diala-Ibe	C.	Männlich	2009-03-02T23:00:00.000Z	dialakingsley2@gmail.com	49123456789	Goethestraße, 23a	Arnstadt	99310	2024-03-29 21:23:29.946	Herr	Umschreibung	Französisch	Kleinere Inselbesitzungen der Vereinigten Staaten	f	\N	2024-03-29 21:23:29.946	2024-03-04 23:00:00	\N			Nepal			Dr.	590.99	0.00	Algerien	\N	0.00	bnZnmzeFVOydYgnNaXxt	2024-03-29 21:10:28.114	Aktiv	df7050dd-dcdd-4ed1-92cb-ff32654ec1d0	e7600180-53a4-4e70-9986-92364409c713
4038842273	James	Diala-Ibe	Markus	Männlich	2009-03-31T22:00:00.000Z	donbuski2@gmail.com	49123456789	Goethestraße, 23a	Arnstadt	99310	2024-04-01 11:18:37.168	Herr	Ersterteilung	Bulgarisch	Dschibuti	t	\N	2024-04-01 11:18:37.168	2024-03-31 22:00:00	\N			Leipzig	0435359340	Arnstadt	Dr.	0.00	0.00	Åland	\N	0.00	ACGNAHTmqzhajFVtiSpS	2024-04-01 10:40:21.768	Aktiv	c823d7e1-c0df-45a0-899c-9d542a8a26bb	460ee5a1-7f7c-4da9-a491-cf68ac6c4025
3054494757	Emily	Johnson	Rosemary	Weiblich	2009-12-02T23:00:00.000Z	emilyjohnson@gmail.com	49343535622	Mittelweg 3	Waltershausen	99880	2024-12-13 22:34:07.316	Frau	Erweiterung	Griechisch	Amerikanisch-Samoa	f	\N	2024-12-13 22:34:07.316	2024-11-26 23:00:00	\N			Paris			Prof. Dr.	0.00	0.00	Deutschland	\N	0.00	ACGNAHTmqzhajFVtiSpS	2024-12-13 22:32:26.211	Aktiv	df7050dd-dcdd-4ed1-92cb-ff32654ec1d0	0ace2374-d652-4b7f-a862-5264153d03e3
3376445416	Amin	Abdul Rahim		Männlich	1990-06-14T22:00:00.000Z	emin09859@gmail.com	491630064326	Wolfstraße 10	Nordhausen	99734	2024-04-20 13:09:32.438	Herr	Ersterteilung	Arabisch	Dominikanische Republik	t	\N	2024-04-20 13:09:32.438	\N	\N			Alkamechli	0213744494	Erfurt		-45.00	0.00	Syrien	\N	0.00	sFefEiKPwTXzjFwNcxBd	2024-03-20 14:06:57	Aktiv	509dcca7-086f-48e3-8669-a087e73ca5bf	7f0bdba2-407d-4b8e-a846-ab41e92669e1
7070650475	Emma	Winfred	Maria	Weiblich	1999-03-18T23:00:00.000Z	emmawinfred@gmail.com	4923435234	Markusweg 2	Oberasbach	90522	2025-03-25 23:28:58.416	Frau	Ersterteilung	Deutsch	Deutschland	f	\N	2025-03-25 23:28:58.416	2025-03-11 23:00:00	\N	\N	\N	Leipzig	\N	\N	\N	0.00	0.00	Deutschland	\N	0.00	sFefEiKPwTXzjFwNcxBd	2025-03-25 21:14:48.069	Aktiv	c823d7e1-c0df-45a0-899c-9d542a8a26bb	8d6abbc3-0a83-430d-8f82-33b530eca03b
2273739032	Hilal	Ajalani		Männlich	1997-01-19T23:00:00.000Z	aglanihlal3@gmail.com	4915734562910	Rigaer Straße 3	Erfurt	99091	2024-04-20 14:29:33.412	Herr	Ersterteilung	Arabisch	Luxemburg	f	\N	2024-04-20 14:29:33.412	2025-03-12 23:00:00	\N			Azzerba		Erfurt	Prof.	130.32	0.00	Syrien	\N	0.00	sFefEiKPwTXzjFwNcxBd	2024-04-15 14:25:36	Aktiv	c823d7e1-c0df-45a0-899c-9d542a8a26bb	d16e6a43-611d-46a3-8922-0d4947baa848
\.


--
-- Data for Name: StudentPaymentMethod; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."StudentPaymentMethod" (id, name, description, created_at, deleted_at, archived_at, is_active) FROM stdin;
659609989629131952450642248245	Rechnung	Eine formelle Zahlungsaufforderung, in der Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen aufgeführt sind. Sie enthält Angaben zum Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und eine Zahlungsfrist. 	2024-03-08 07:53:27.787	\N	\N	t
135007189561518553234908475962	Paypal	PayPal ermöglicht das einfache Erstellen und Versenden von Rechnungen sowie sichere Online-Zahlungen.	2024-03-08 08:01:39.24	\N	\N	f
121195814431656564109759725347	Kreditkarte	Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird. 	2024-03-08 08:04:05.787	\N	\N	t
552047667678217090249727432225	Bargeld (Kasse)	Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird. Es erfordert keine Bankverbindung und wird häufig für kleinere Beträge genutzt.	2024-03-08 08:01:54.107	\N	\N	t
145266325995763126847024019964	Banküberweisung	Eine formelle Zahlungsaufforderung mit Angaben zu Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen. Enthält Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und Zahlungsfrist. Zahlung per Banküberweisung.	2024-03-08 08:02:01.195	\N	\N	t
121195814431656564101234567890	Karte (Kasse)	Ein Zahlungsbeleg für Kartenzahlungen an der Kasse. Er enthält Informationen zum Händler, Datum, Uhrzeit, Betrag, Zahlungsart und ggf. eine Transaktionsnummer.	2024-04-13 12:40:59.149	\N	\N	t
\.


--
-- Data for Name: TaxRate; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TaxRate" (rate, description, applicable_rules, is_active, created_at, archived_at, deleted_at, id) FROM stdin;
19	Standard 19% Mehrwertsteuer	Steuerpflichtig mit 19% USt.	t	2024-11-02 21:57:58.066	\N	\N	10efb6af-1019-44f5-916a-2d2c0923f728
0	Steuerfrei gemäß § 4 Nr. 21 UStG	Steuerfrei nach § 4 Nr. 21 UStG	t	2024-11-02 21:57:58.076	\N	\N	6d640602-80a7-4e89-a260-7b2f0aaca001
0	Durchlaufender Posten	Durchlaufender Posten	t	2024-11-02 21:57:58.077	\N	\N	5a28bc29-9a9c-4a18-b93b-fc7bf3f0b269
7	Ermäßigter Steuersatz	Ermäßigter Steuersatz	t	2024-11-02 21:57:58.079	\N	\N	ed964cdf-0073-453b-92ae-06478abc1586
\.


--
-- Data for Name: TestPlanner; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TestPlanner" (id, type, test_center_id, created_at, deleted_at, archived_at, notes, date, seats_available, seats_booked, status, class_id) FROM stdin;
43834892348345	Theorie	XFwBsdiZTaPlqRNDpEoK	2024-10-23 19:27:12.989	\N	\N	<p>This is a note</p>	2025-01-23T19:00:00.000Z	5	1	Abgeschlossen	JYLgAKxmslaNXTKNhVlt
rzkvhtuXZLLQrYBoyTsA	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-04 14:01:11.139	\N	\N		2025-01-23T14:00:00.000Z	1	0	Geplant	nfUpxxXbHDnDuOmoEgTq
KdrVnJoNdalXCffPHwGp	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-17 12:47:41.126	\N	\N		2025-01-24T12:00:00.000Z	3	0	Geplant	JYLgAKxmslaNXTKNhVlt
hNCIWJSiPGUcTqVINmqW	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-04 13:49:48.973	\N	\N		2025-01-17T13:00:00.000Z	2	1	Geplant	jBFFwdNJbYMCeGkUNSeL
XUsuRDbVvLacxmIJLYNS	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-21 22:05:16.106	\N	\N		2025-02-21T16:00:00.000Z	5	0	Geplant	jEuREKMZHhSHsurOyFHf
uqMBJffOlURBuRCfZsvD	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-28 21:11:21.558	\N	\N		2025-01-31T10:00:00.000Z	2	2	Geplant	JYLgAKxmslaNXTKNhVlt
iRBmDdMrrEgeHklfHweX	Theorie	mKlSfgLLsvcOxoWvMPgw	2024-10-24 20:07:19.707	\N	\N		2025-02-28T10:00:00.000Z	4	0	Abgesagt	JYLgAKxmslaNXTKNhVlt
ifoilvSvyXDXMvsQpeAI	Theorie	XFwBsdiZTaPlqRNDpEoK	2025-01-30 22:27:11.485	\N	\N		2025-02-12T13:30:00.000Z	5	1	Geplant	JYLgAKxmslaNXTKNhVlt
bhhAdtGaGgZjXRQJbMCr	Praxis	XFwBsdiZTaPlqRNDpEoK	2025-02-05 18:47:28.163	\N	\N		2025-02-21T14:30:00.000Z	2	0	Geplant	jBFFwdNJbYMCeGkUNSeL
jglBwotgPYlEGfryHrgj	Theorie	XFwBsdiZTaPlqRNDpEoK	2024-11-02 17:18:41.706	\N	2025-02-05 20:51:40		2025-01-05T15:30:00.000Z	3	2	Archiviert	JYLgAKxmslaNXTKNhVlt
SyAadLTAAhXyUGDRCnQW	Praxis	mKlSfgLLsvcOxoWvMPgw	2025-01-02 21:12:39.064	\N	2025-02-05 20:51:44		2025-01-09T12:00:00.000Z	5	1	Archiviert	JYLgAKxmslaNXTKNhVlt
uJacZfhegPFwxjWniDsR	Praxis	XFwBsdiZTaPlqRNDpEoK	2025-01-03 20:27:34.951	\N	2025-02-05 20:51:46		2025-01-10T10:00:00.000Z	2	0	Archiviert	JYLgAKxmslaNXTKNhVlt
drlczqcUfFUBWOSgGktm	Theorie	mKlSfgLLsvcOxoWvMPgw	2025-03-10 21:03:28.388	\N	\N		2025-03-11T10:00:00.000Z	10	2	Geplant	nfUpxxXbHDnDuOmoEgTq
LaDgVDwDyJjUqUYVNTvi	Praxis	mKlSfgLLsvcOxoWvMPgw	2025-02-05 20:58:30.608	2025-02-05 22:01:49	\N		2025-02-05T19:00:00.000Z	7	0	Geplant	beIhaTabaUhLfPvpEkHI
AfoAjNvVcFgINwZMQPmW	Theorie	mKlSfgLLsvcOxoWvMPgw	2025-03-12 10:35:08.436	\N	\N		2025-03-13T08:00:00.000Z	10	1	Geplant	nfUpxxXbHDnDuOmoEgTq
PJGxjxVbKWvTXqYpMbJR	Theorie	mKlSfgLLsvcOxoWvMPgw	2025-03-10 10:39:25.618	\N	\N		2025-03-12T08:30:00.000Z	1	1	Geplant	nfUpxxXbHDnDuOmoEgTq
ndaOxjiLCEThSuyxLwNh	Praxis	mKlSfgLLsvcOxoWvMPgw	2025-03-12 15:38:17.617	\N	\N		2025-03-13T09:00:00.000Z	4	1	Geplant	nfUpxxXbHDnDuOmoEgTq
zjNsUGaOwAznLQadiHNh	Praxis	XFwBsdiZTaPlqRNDpEoK	2025-03-12 20:57:49.777	\N	\N		2025-03-14T11:00:00.000Z	5	2	Geplant	JYLgAKxmslaNXTKNhVlt
SknAVZcEhYkcpxKYAuNJ	Praxis	XFwBsdiZTaPlqRNDpEoK	2024-10-30 19:09:06.775	\N	\N		2025-01-23T11:00:00.000Z	3	3	Abgesagt	JYLgAKxmslaNXTKNhVlt
YoVhQKDpThmwwUswxzts	Praxis	XFwBsdiZTaPlqRNDpEoK	2024-10-24 20:37:35.365	\N	\N		2025-01-30T11:30:00.000Z	2	1	Geplant	JYLgAKxmslaNXTKNhVlt
603294284960236	Praxis	mKlSfgLLsvcOxoWvMPgw	2024-10-23 20:18:05.819	\N	\N	\N	2025-01-28T16:00:00.792Z	3	1	Aufgeschoben	JYLgAKxmslaNXTKNhVlt
\.


--
-- Data for Name: Theme; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Theme" (id, user_id, color_scheme, layout_style, color_palette, created_at, deleted_at, archived_at) FROM stdin;
\.


--
-- Data for Name: Ticket; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Ticket" (id, valid, student_id, units, price, drive_type, comment, payment_method, paid, order_id, created_at, deleted_at, archived_at) FROM stdin;
\.


--
-- Data for Name: TrainingAppointment; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TrainingAppointment" (type, status, price, instructor_id, created_at, deleted_at, student_id, archived_at, vehicle_id, notes, test_info_id, class_id, units, "end", is_paid, start, updated_at, id) FROM stdin;
Fehlstunde	ausstehend	\N	9268107676	2025-02-19 00:29:08.953	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 14:30:00	f	2025-02-21 13:00:00	2025-02-20 20:42:31.559	41833a02-a705-4eca-adf2-2adf07f2e6ec
Unterweisung	ausstehend	\N	9268107676	2025-02-19 00:15:09.069	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 11:30:00	f	2025-02-21 10:00:00	2025-02-20 21:36:03.796	3d4af54f-0e82-471e-9984-a23377f3efc2
Überlandfahrt	ausstehend	\N	7594311379	2025-02-21 14:52:06.139	\N	3376445416	\N	03480	\N	\N	JYLgAKxmslaNXTKNhVlt	3	2025-02-21 17:45:00	f	2025-02-21 15:30:00	2025-02-21 14:52:06.139	d86cc983-cad2-47ce-9a1b-7aa0d710552d
Autobahnfahrt	ausstehend	\N	9268107676	2025-02-18 23:23:03.631	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 08:30:00	f	2025-02-19 07:00:00	2025-02-18 23:23:03.631	9e253b9b-c26f-4c23-8ba9-bd5db1a8e32a
Fehlstunde	ausstehend	\N	9268107676	2025-02-18 23:23:39.875	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-19 09:15:00	f	2025-02-19 08:30:00	2025-02-18 23:23:39.875	7ec7110a-5e8b-450c-969b-8bedfa14c8e8
Grundfahraufgabe	ausstehend	\N	9268107676	2025-02-18 23:24:19.587	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 10:45:00	f	2025-02-19 09:15:00	2025-02-18 23:24:19.587	2c5ae798-a867-4b48-bfa8-f3cbffe16c4d
Fehlstunde	ausstehend	\N	9268107676	2025-02-18 23:55:06.498	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 12:15:00	f	2025-02-19 10:45:00	2025-02-18 23:55:06.498	be6d9f23-6b62-4113-b58c-72ed86f18875
Nachtfahrt	ausstehend	\N	9268107676	2025-02-18 23:55:41.735	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	3	2025-02-19 14:30:00	f	2025-02-19 12:15:00	2025-02-18 23:55:41.735	e71d8e1c-9e30-4812-beb1-fdb639e5a3e9
Fehlstunde	ausstehend	\N	9396757055	2025-01-09 14:47:04.223	\N	4038842273	\N	22603	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-21 10:15:00	f	2025-01-21 08:45:00	2025-01-09 14:47:04.223	52d178d1-a7a4-4fe8-8eef-ff1db600ba9f
Grundfahraufgabe	ausstehend	\N	9396757055	2025-01-09 16:29:36.862	\N	4038842273	\N	31252	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-21 11:45:00	f	2025-01-21 10:15:00	2025-01-09 16:29:36.862	1a87f1db-b6a1-44aa-b205-02c9098b9ac4
Autobahnfahrt	ausstehend	\N	9396757055	2025-01-15 15:40:38.843	\N	4038842273	\N	35923	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-22 09:45:00	f	2025-01-22 08:15:00	2025-01-15 15:40:38.843	1e8b9097-9985-49d4-875e-7f244e92f924
Autobahnfahrt	ausstehend	\N	9396757055	2025-01-15 16:13:53.946	\N	4038842273	\N	70070	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-24 08:30:00	f	2025-01-24 07:00:00	2025-01-15 16:13:53.946	316012a1-e736-403c-9a34-f6949b45874e
Schaltkompetenz	ausstehend	\N	9396757055	2025-01-15 18:47:53.461	\N	4038842273	\N	46460	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-24 10:00:00	f	2025-01-24 08:30:00	2025-01-15 18:47:53.461	14acbc63-2ed7-4528-afe3-2356add2ef21
Übungsfahrt	ausstehend	\N	9396757055	2025-01-15 18:49:15.725	\N	4038842273	\N	03480	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-24 11:30:00	f	2025-01-24 10:00:00	2025-01-15 18:49:15.725	4e9a6331-3741-4417-9fb0-b28ad4d870e8
Überlandfahrt	ausstehend	\N	9396757055	2025-01-15 18:51:20.713	\N	4038842273	\N	79219	\N	\N	jBFFwdNJbYMCeGkUNSeL	4	2025-01-24 14:30:00	f	2025-01-24 11:30:00	2025-01-15 18:51:20.713	be821e4a-3e19-440e-9dd9-9838fb2e1a56
Nachtfahrt	ausstehend	\N	9396757055	2025-01-15 18:53:42.945	\N	4038842273	\N	31252	\N	\N	jBFFwdNJbYMCeGkUNSeL	4	2025-01-23 14:00:00	f	2025-01-23 11:00:00	2025-01-15 18:53:42.945	8a123371-d6db-483d-99ac-5766254037cd
Unterweisung	ausstehend	\N	9396757055	2025-01-15 18:55:07.236	\N	4038842273	\N	22603	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-23 15:30:00	f	2025-01-23 14:00:00	2025-01-15 18:55:07.236	81c44e72-2b6f-4425-afb1-86de71086d45
Überlandfahrt	ausstehend	\N	9396757055	2025-01-15 19:00:37.297	\N	4038842273	\N	35923	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-22 16:30:00	f	2025-01-22 15:00:00	2025-01-15 19:00:37.297	e7aa7774-9908-4da5-bbdf-07237b6a0254
Schaltkompetenz	ausstehend	\N	9396757055	2025-01-16 19:05:54.138	\N	4038842273	\N	35923	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-01-28 17:00:00	f	2025-01-28 14:30:00	2025-01-16 19:05:54.138	bf938e84-bcaf-45ce-beb7-398cad44ba56
Theorie	ausstehend	\N	\N	2025-01-17 13:31:56.519	\N	4038842273	\N	\N	\N	hNCIWJSiPGUcTqVINmqW	jBFFwdNJbYMCeGkUNSeL	\N	2025-01-17 00:45:00	f	2025-01-17 00:00:00	2025-01-17 13:31:56.519	bccc11b6-0312-4e1c-8f21-92122f49b024
Autobahnfahrt	ausstehend	\N	7594311379	2025-01-28 21:04:44.498	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-01-30 10:30:00	f	2025-01-30 08:00:00	2025-01-28 21:04:44.498	8d4aac44-ae59-4d92-9899-e219074b18fe
Grundfahraufgabe	ausstehend	\N	7594311379	2025-01-28 21:09:32.754	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-01-30 14:00:00	f	2025-01-30 11:30:00	2025-01-28 21:09:32.754	43cea37c-221b-41d4-96dd-479a4dbba776
Theorie	ausstehend	\N	\N	2025-01-28 21:12:15.251	\N	3376445416	\N	\N	\N	uqMBJffOlURBuRCfZsvD	JYLgAKxmslaNXTKNhVlt	\N	2025-01-31 00:45:00	f	2025-01-31 00:00:00	2025-01-28 21:12:15.251	29adc744-eb67-46c7-b891-b490e1701733
Theorie	ausstehend	\N	\N	2025-01-28 21:12:49.309	\N	3376445416	\N	\N	\N	uqMBJffOlURBuRCfZsvD	JYLgAKxmslaNXTKNhVlt	\N	2025-01-31 00:45:00	f	2025-01-31 00:00:00	2025-01-28 21:12:49.309	d5afa5f9-6f23-4ddd-8d80-27a8c58c7680
Übungsfahrt	ausstehend	\N	9268107676	2025-01-30 22:17:59.711	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-20 10:30:00	f	2025-02-20 08:00:00	2025-01-30 22:17:59.711	a794250a-e759-4c12-9833-716f0ea03a2c
Simulatorstunde	ausstehend	\N	9268107676	2025-01-30 22:21:41.943	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-20 14:00:00	f	2025-02-20 11:30:00	2025-01-30 22:21:41.943	07bc595b-30b4-4f35-9063-ad5794627b93
Theorie	ausstehend	\N	\N	2025-01-30 22:29:07.106	\N	2273739032	\N	\N	\N	ifoilvSvyXDXMvsQpeAI	JYLgAKxmslaNXTKNhVlt	\N	2025-02-12 00:45:00	f	2025-02-12 00:00:00	2025-01-30 22:29:07.106	ffe7f5e2-5f33-4714-a857-35ad350a8801
Nachtfahrt	ausstehend	\N	9268107676	2025-02-12 00:18:41.616	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-13 10:30:00	f	2025-02-13 08:00:00	2025-02-12 00:18:41.616	95b855ee-b23d-4ff1-a980-24b0231a3b3a
Unterweisung	ausstehend	\N	9268107676	2025-02-18 23:56:08.148	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-19 15:15:00	f	2025-02-19 14:30:00	2025-02-18 23:56:08.148	2e174921-4da6-4a74-9fbd-eafbc03b8754
Überlandfahrt	ausstehend	\N	9268107676	2025-02-18 23:56:44.16	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-19 16:00:00	f	2025-02-19 15:15:00	2025-02-18 23:56:44.16	511c7356-3045-4956-bea5-114d4d6a2ec7
Autobahnfahrt	ausstehend	\N	9268107676	2025-02-19 00:11:06.374	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-20 07:45:00	f	2025-02-20 07:00:00	2025-02-19 00:11:06.374	c2d5fba9-1b79-4fe2-af14-5dd7a256c0e9
Autobahnfahrt	ausstehend	\N	9268107676	2025-02-19 00:12:33.365	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-20 11:15:00	f	2025-02-20 10:30:00	2025-02-19 00:12:33.365	84e63eaa-c00f-40c4-988c-6a183e766c45
Nachtfahrt	ausstehend	\N	9268107676	2025-02-19 00:13:15.759	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	3	2025-02-20 16:15:00	f	2025-02-20 14:00:00	2025-02-19 00:13:15.759	812579b3-a181-49d4-8b74-14c71825bf99
Autobahnfahrt	ausstehend	\N	9396757055	2025-02-19 00:16:41.445	\N	4038842273	\N	22603	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-19 08:30:00	f	2025-02-19 07:00:00	2025-02-19 00:16:41.445	00a3e9f2-da51-4eeb-87e5-8bcf3fd7899e
Fehlstunde	ausstehend	\N	9396757055	2025-02-19 00:17:17.237	\N	4038842273	\N	70070	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-19 10:00:00	f	2025-02-19 08:30:00	2025-02-19 00:17:17.237	1868b632-fa0b-4355-a28d-9596d641ddc3
Schaltkompetenz	ausstehend	\N	9396757055	2025-02-19 00:17:50.783	\N	4038842273	\N	70070	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-19 11:30:00	f	2025-02-19 10:00:00	2025-02-19 00:17:50.783	9b74f2df-b829-439e-b332-6eff1cdc4d31
Nachtfahrt	ausstehend	\N	9396757055	2025-02-19 00:18:03.021	\N	4038842273	\N	03480	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-19 13:00:00	f	2025-02-19 11:30:00	2025-02-19 00:18:03.021	9cdb69cc-43fd-4468-9414-f7c51a87ac33
Fehlstunde	ausstehend	\N	9396757055	2025-02-19 00:18:16.288	\N	4038842273	\N	31252	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-19 14:30:00	f	2025-02-19 13:00:00	2025-02-19 00:18:16.288	2f75d9e4-d5a4-4da9-af18-b4d13a8193e0
Fehlstunde	ausstehend	\N	0938560913	2025-02-19 00:18:41.32	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-19 08:30:00	f	2025-02-19 07:00:00	2025-02-19 00:18:41.32	5e64190d-4f13-4e7b-b9c8-8495627fd98b
Unterweisung	ausstehend	\N	0938560913	2025-02-19 00:19:02.558	\N	3732147651	\N	97328	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-19 10:00:00	f	2025-02-19 08:30:00	2025-02-19 00:19:02.558	8b67c354-79a0-4eae-a80c-168317843cfe
Schaltkompetenz	ausstehend	\N	0938560913	2025-02-19 00:19:19.407	\N	3732147651	\N	76780	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-19 11:30:00	f	2025-02-19 10:00:00	2025-02-19 00:19:19.407	ef9a5b4a-829d-4dce-bb5f-38288ceb505e
Nachtfahrt	ausstehend	\N	0938560913	2025-02-19 00:19:39.432	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-19 13:30:00	f	2025-02-19 12:00:00	2025-02-19 00:19:39.432	1a9d3ae2-1d13-4e85-86ef-f5b7578948f3
Überlandfahrt	ausstehend	\N	0938560913	2025-02-19 00:19:57.492	\N	3732147651	\N	76780	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-19 15:00:00	f	2025-02-19 13:30:00	2025-02-19 00:19:57.492	2fd02d0d-7fc4-460e-bb21-3a42d793ef8f
Grundfahraufgabe	ausstehend	\N	7594311379	2025-02-19 00:20:47.969	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 08:30:00	f	2025-02-19 07:00:00	2025-02-19 00:20:47.969	d84ed663-37b5-4ace-a565-e5a0333b4832
Simulatorstunde	ausstehend	\N	7594311379	2025-02-19 00:21:04.734	\N	3376445416	\N	03480	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 10:00:00	f	2025-02-19 08:30:00	2025-02-19 00:21:04.734	ed6ff7e6-3c10-489f-8e23-969de1f90884
Fehlstunde	ausstehend	\N	7594311379	2025-02-19 00:23:47.634	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 11:30:00	f	2025-02-19 10:00:00	2025-02-19 00:23:47.634	9b961134-8adc-4864-9900-6b7dcc7703b3
Autobahnfahrt	ausstehend	\N	7594311379	2025-02-19 00:25:26.795	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 15:30:00	f	2025-02-19 14:00:00	2025-02-19 00:25:26.795	585407ce-3de0-49c9-af84-10bc5e8eecd2
Nachtfahrt	ausstehend	\N	7594311379	2025-02-19 00:26:51.825	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-19 14:00:00	f	2025-02-19 12:30:00	2025-02-19 00:26:51.825	cf76f81e-11cb-41f7-b4ee-256a1d8e8753
Übungsfahrt	ausstehend	\N	7594311379	2025-02-19 00:27:32.783	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-19 12:15:00	f	2025-02-19 11:30:00	2025-02-19 00:27:32.783	041471d6-fd04-4432-a7f1-8fe4a57e9ac0
Unterweisung	ausstehend	\N	0938560913	2025-02-22 20:13:05.765	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-24 16:00:00	f	2025-02-24 14:30:00	2025-02-22 20:13:05.765	93a1a861-267b-4f64-b4ca-e879e33ffb36
Fehlstunde	ausstehend	\N	5947081708	2025-02-24 14:13:02.601	\N	3054494757	\N	97328	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-27 08:30:00	f	2025-02-27 07:00:00	2025-02-24 14:32:57.783	65e388ab-e144-45e5-aa6b-5c2ddc71254a
Schaltkompetenz	ausstehend	\N	0938560913	2025-02-22 19:31:08.332	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-26 08:45:00	f	2025-02-26 07:15:00	2025-02-22 20:13:21.26	0af8838d-960a-4799-b922-c3d29afa12f6
Autobahnfahrt	ausstehend	\N	9268107676	2025-02-19 00:31:02.572	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 16:00:00	f	2025-02-21 14:30:00	2025-02-20 20:42:27.188	98f998c3-befe-472d-b1b6-0ebc9949fe00
Nachtfahrt	ausstehend	\N	9268107676	2025-02-19 00:29:26.445	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 13:00:00	f	2025-02-21 11:30:00	2025-02-20 20:42:36.081	fc5c29e1-984c-484a-8cb0-315b588c7d9d
Übungsfahrt	ausstehend	\N	0938560913	2025-02-22 20:08:45.14	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-27 14:30:00	f	2025-02-27 13:00:00	2025-02-22 20:13:24.041	e36740e5-e57d-4ba8-a6ba-7c0512b1d084
Autobahnfahrt	ausstehend	\N	5947081708	2025-02-22 21:04:35.415	\N	3054494757	\N	97328	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-25 08:30:00	f	2025-02-25 07:00:00	2025-02-24 14:34:47.08	0b9bc62a-7ccb-4586-b684-ce40e3f79fd0
Übungsfahrt	ausstehend	\N	0938560913	2025-02-22 19:40:18.123	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-25 11:30:00	f	2025-02-25 10:00:00	2025-02-22 20:23:30.571	617ea133-62a5-45eb-bf3f-64356a57594e
Grundfahraufgabe	ausstehend	\N	5947081708	2025-02-22 21:05:34.942	\N	3054494757	\N	97328	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-26 11:00:00	f	2025-02-26 09:30:00	2025-02-22 21:05:34.942	3a67a7fc-8c94-4021-baeb-6e897f7e6800
Überlandfahrt	ausstehend	\N	7594311379	2025-02-26 12:30:47.389	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-26 14:30:00	f	2025-02-26 13:00:00	2025-02-26 12:30:47.389	3ab56f79-44c9-4a28-bc95-d3fe026906a7
Unterweisung	ausstehend	\N	5947081708	2025-02-22 21:05:46.769	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	1	2025-02-25 12:30:00	f	2025-02-25 11:00:00	2025-02-22 21:06:02.031	bb040f87-1395-417a-b9ae-0155f965dedf
Schaltkompetenz	ausstehend	\N	7594311379	2025-02-21 19:40:26.623	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-24 08:30:00	f	2025-02-24 07:00:00	2025-02-22 19:26:13.59	483d4b20-b526-46aa-a7d1-2529f1fe6f9e
Überlandfahrt	ausstehend	\N	9396757055	2025-02-22 19:27:29.298	\N	4038842273	\N	03480	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-24 08:30:00	f	2025-02-24 07:00:00	2025-02-22 19:27:29.298	5cbe03fd-96ca-4eda-b693-9e3646dd1622
Fehlstunde	ausstehend	\N	9396757055	2025-02-22 19:28:23.805	\N	4038842273	\N	22603	\N	\N	jBFFwdNJbYMCeGkUNSeL	2	2025-02-24 10:00:00	f	2025-02-24 08:30:00	2025-02-22 19:28:23.805	46f4f040-6d22-498f-878c-1361da62b516
Autobahnfahrt	ausstehend	\N	0938560913	2025-02-19 16:44:35.875	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-20 08:30:00	f	2025-02-20 07:00:00	2025-02-19 20:24:36.361	db47772f-1b0e-44ad-b6ae-2b576d8885d4
Überlandfahrt	ausstehend	\N	9268107676	2025-02-19 00:14:53.864	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	1	2025-02-21 10:00:00	f	2025-02-21 08:30:00	2025-02-20 21:37:02.786	b213cfc7-e2bf-4a0c-8dc6-9b812bd15bf1
Fehlstunde	ausstehend	\N	0938560913	2025-02-19 01:11:01.313	\N	3732147651	\N	35923	\N	\N	DzIHcRqtrVQVbowfafzb	2	2025-02-20 10:00:00	f	2025-02-20 08:30:00	2025-02-19 20:25:32.374	e344d7d9-7e25-4e1a-a4e8-46a68e9d0891
Nachtfahrt	ausstehend	\N	0938560913	2025-02-22 19:39:26.688	\N	3054494757	\N	76780	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-24 10:00:00	f	2025-02-24 08:30:00	2025-02-22 19:39:26.688	326631b7-8a5f-4eca-a15a-bf58ea4089d8
Simulatorstunde	ausstehend	\N	5947081708	2025-02-22 21:08:03.963	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-26 14:15:00	f	2025-02-26 12:45:00	2025-02-22 21:08:09.27	f5b77db5-ec7f-4c78-8b86-34edc6e8f21d
Fehlstunde	ausstehend	\N	9268107676	2025-02-20 21:37:56.452	\N	2273739032	\N	46460	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 08:30:00	f	2025-02-21 07:00:00	2025-02-20 22:24:35.303	75eced85-39a4-4aba-89ab-c34a3214891c
Autobahnfahrt	ausstehend	\N	5947081708	2025-03-07 20:42:31.889	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-11 08:30:00	f	2025-03-11 07:00:00	2025-03-07 20:47:05.461	15a1fd9b-de30-4669-9aab-7035389c3f4f
Nachtfahrt	ausstehend	\N	5947081708	2025-03-09 19:06:07.147	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-10 13:30:00	f	2025-03-10 12:00:00	2025-03-09 19:06:07.147	9d594e82-5dca-47be-a5fa-e03d7dedf052
Schaltkompetenz	ausstehend	\N	5947081708	2025-02-22 21:10:24.128	\N	3054494757	\N	87126	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-24 15:15:00	f	2025-02-24 13:45:00	2025-02-22 21:10:24.128	a519f87b-1e74-4a03-92e8-7b5885d12e97
Simulatorstunde	ausstehend	\N	9268107676	2025-02-20 21:38:52.992	\N	2273739032	\N	35923	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-02-21 17:30:00	f	2025-02-21 16:00:00	2025-02-21 10:23:18.489	da28a1b0-e692-4cb1-9aa8-bf7543ee6fe4
Fehlstunde	ausstehend	\N	5947081708	2025-02-22 21:05:23.371	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	3	2025-02-24 09:15:00	f	2025-02-24 07:00:00	2025-02-22 21:11:20.004	e7e59ee8-bd47-4e98-be3b-1bcf748be5f8
Nachtfahrt	ausstehend	\N	5947081708	2025-02-22 21:06:23.269	2025-02-22 22:25:50.132	3054494757	\N	97328	\N	\N	nfUpxxXbHDnDuOmoEgTq	1	2025-02-28 09:15:00	f	2025-02-28 07:00:00	2025-02-22 22:25:50.134	49f54eb5-c67a-466a-be9c-6d6fc05286f0
Überlandfahrt	ausstehend	\N	5947081708	2025-02-22 21:08:57.332	2025-02-24 13:37:02.385	3054494757	\N	70070	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-27 09:00:00	f	2025-02-27 07:30:00	2025-02-24 13:37:02.406	d6a21726-d0f6-458f-90ff-15a524c75860
Autobahnfahrt	ausstehend	\N	0938560913	2025-02-22 19:56:37.674	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-02-24 13:00:00	f	2025-02-24 11:30:00	2025-02-22 20:08:11.12	41708c69-e407-4384-b3f1-71bf7c0b8cf3
Fehlstunde	ausstehend	\N	5947081708	2025-03-09 18:50:36.056	\N	3054494757	\N	97328	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-10 15:00:00	f	2025-03-10 13:30:00	2025-03-09 19:06:59.089	b534460a-6479-4796-a08f-0cba81e2a988
Fehlstunde	ausstehend	\N	5947081708	2025-02-22 21:06:38.827	2025-02-24 13:40:10.163	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	1	2025-02-27 13:30:00	f	2025-02-27 12:00:00	2025-02-24 13:40:10.164	1460d9fd-597d-49fe-9474-629f8b1be1a2
Fehlstunde	ausstehend	\N	0938560913	2025-03-10 09:24:49.347	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	1	2025-03-10 12:45:00	f	2025-03-10 12:00:00	2025-03-10 09:24:49.347	cbb4da49-3c02-41b9-b249-0c69332f4c05
Schaltkompetenz	ausstehend	\N	5947081708	2025-03-10 09:27:47.252	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	1	2025-03-10 12:00:00	f	2025-03-10 11:15:00	2025-03-10 09:27:47.252	ee150a73-d2c1-4151-a8af-1e87f53bf9dd
Übungsfahrt	ausstehend	\N	5947081708	2025-03-10 09:29:54.005	\N	3054494757	\N	87126	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-10 11:00:00	f	2025-03-10 09:30:00	2025-03-10 09:29:54.005	69ab04aa-55c0-4ebd-8b6b-6f678a1520d9
Überlandfahrt	ausstehend	\N	0938560913	2025-03-10 09:57:27.165	\N	3054494757	\N	76780	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-10 10:30:00	f	2025-03-10 09:00:00	2025-03-10 09:57:27.165	acb18916-1d3f-4dd7-8d35-2e319f226dee
Übungsfahrt	ausstehend	\N	0938560913	2025-03-10 10:01:32.279	\N	3054494757	\N	35923	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-10 14:30:00	f	2025-03-10 13:00:00	2025-03-10 10:01:32.279	c2cadd9f-eb4a-4ee8-a767-9d5b64f2da5f
Theorie	ausstehend	\N	\N	2025-03-12 15:21:36.585	\N	3054494757	\N	\N	\N	AfoAjNvVcFgINwZMQPmW	nfUpxxXbHDnDuOmoEgTq	\N	2025-03-13 08:45:00	f	2025-03-13 08:00:00	2025-03-12 15:21:36.585	30511d7f-2f10-4b18-bc55-d2c07c7aea7e
Praxis	ausstehend	\N	5947081708	2025-03-12 15:39:27.028	\N	3054494757	\N	\N	\N	ndaOxjiLCEThSuyxLwNh	nfUpxxXbHDnDuOmoEgTq	\N	2025-03-13 10:30:00	f	2025-03-13 09:00:00	2025-03-12 18:00:56.938	1c642480-a90a-441d-8a37-e06999a14e0b
Überlandfahrt	ausstehend	\N	5947081708	2025-03-12 20:55:08.069	\N	3054494757	\N	21544	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-14 12:15:00	f	2025-03-14 10:45:00	2025-03-12 20:55:08.069	a340d086-b01f-4f71-99df-36a35be37bcc
Praxis	ausstehend	\N	9268107676	2025-03-12 21:04:47.96	\N	2273739032	\N	35923	\N	zjNsUGaOwAznLQadiHNh	JYLgAKxmslaNXTKNhVlt	\N	2025-03-14 11:45:00	f	2025-03-14 11:00:00	2025-03-12 21:04:47.96	99e41f64-8852-4cf3-8be2-6f904e7ffa87
Praxis	ausstehend	\N	7594311379	2025-03-12 21:01:50.354	\N	3376445416	\N	21544	\N	zjNsUGaOwAznLQadiHNh	JYLgAKxmslaNXTKNhVlt	\N	2025-03-14 12:30:00	f	2025-03-14 11:00:00	2025-03-12 21:05:55.195	1081970c-4581-42bc-9313-9f1e973dca45
Schaltkompetenz	ausstehend	\N	5947081708	2025-03-16 21:46:33.951	\N	3054494757	\N	31252	\N	\N	nfUpxxXbHDnDuOmoEgTq	2	2025-03-20 09:45:00	f	2025-03-20 08:15:00	2025-03-16 21:46:33.951	d78a5290-fdc1-4ad3-80a6-43d36316a227
Schaltkompetenz	ausstehend	\N	7594311379	2025-03-16 21:47:38.829	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-03-17 08:30:00	f	2025-03-17 07:00:00	2025-03-16 21:48:41.402	e4d225e0-c194-4959-bf11-9c12c0101f46
Nachtfahrt	ausstehend	\N	7594311379	2025-03-16 21:48:09.897	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-03-19 10:00:00	f	2025-03-19 08:30:00	2025-03-16 21:48:22.877	57194b0e-a7ad-4371-886f-10886d581459
Fehlstunde	ausstehend	\N	7594311379	2025-03-16 21:46:55.752	\N	3376445416	\N	21544	\N	\N	JYLgAKxmslaNXTKNhVlt	2	2025-03-21 11:30:00	f	2025-03-21 10:00:00	2025-03-16 21:48:46.855	fe2820f3-6932-4ec2-9c0c-35fd106c8f36
Nachtfahrt	ausstehend	\N	9268107676	2025-03-26 01:31:43.602	\N	7070650475	\N	46460	\N	\N	BvZvSNKaywLDnLEqyKNA	2	2025-03-27 08:30:00	f	2025-03-27 07:00:00	2025-03-26 01:31:43.602	1d325033-afd3-411b-9c4d-3e20a1cdf306
\.


--
-- Data for Name: TrainingCourse; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TrainingCourse" (id, name, description, start_date, end_date, max_participants, bookable_online, created_at, deleted_at, archived_at, overbooking, status) FROM stdin;
1110711694	Weiterbildung BKrFQG - Mai 24 WE	was preloaded using link preload but not used within a few seconds from the window's load event. Please make sure it has an appropriate `as` value and it is preloaded intentionally.	2024-05-18 06:00:00	2024-05-18 15:30:00	20	t	2024-03-12 21:56:20.019	\N	\N	t	Demnächst
3693160375	Weiterbildung BKrFQG - April 24	Weiterbildung BKrFQG - April 24	2024-04-08 07:00:00	2024-04-12 13:00:00	20	t	2024-03-16 14:00:05.75	\N	\N	t	Demnächst
3992218084	Weiterbildung BKrFQG - April 24WE	Weiterbildung BKrFQG - April 24WE	2024-04-13 06:30:00	2024-04-13 13:00:00	20	t	2024-03-16 13:51:51.162	\N	\N	t	Demnächst
3214179566	Weiterbildung BKrFQG- Juni 24 WE	Import trace for requested module: test	2024-06-15 08:00:00	2024-06-15 21:30:00	20	t	2024-03-12 21:52:49.849	\N	\N	t	Demnächst
6788821218	Weiterbildung BKrFQG - Mai 24	Busse und LKW	2024-05-13 06:00:00	2024-05-17 12:00:00	20	t	2024-03-16 08:09:50.601	\N	\N	t	Demnächst
8154215748	Weiterbildung BKrFQG- Febuar 25 WE	The Pro Plan has a spend cap enabled by default to keep costs under control. If you want to scale beyond the plan's included quota, simply switch off the spend cap to pay for additional resources.	2025-02-14 11:00:00	2025-02-28 14:00:00	15	t	2025-02-06 11:41:27.448	\N	2025-02-06 16:47:00	t	Archiviert
0902307646	3234df	sadsf	2024-11-30 17:00:00	2024-12-13 16:00:00	3	t	2024-11-19 15:02:02.195	2025-03-12 22:18:02	\N	f	Demnächst
\.


--
-- Data for Name: TrainingHours; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TrainingHours" (id, class_id, type, mandatory_hours, created_at, deleted_at, updated_at, archived_at, mins_per_hour) FROM stdin;
5cb01412-de4d-4ad6-b58e-6900a3c018df	APUZllZTmcDZwiLXaBMl	Fehlstunde	0	2025-03-15 19:52:47.872	2025-03-16 19:18:52.783	2025-03-16 19:18:52.836	2025-03-16 19:18:27.257	0
a98c29f6-e8a5-48df-804c-0505402fed5f	DzIHcRqtrVQVbowfafzb	Theorie	16	2025-03-16 19:23:43.028	\N	2025-03-16 19:23:43.028	\N	90
2d12fb41-8d6d-4467-a0aa-dd561d1ad2c2	DzIHcRqtrVQVbowfafzb	Überlandfahrt	5	2025-03-16 19:24:16.362	\N	2025-03-16 19:24:16.362	\N	45
707f20eb-307c-40b6-8928-54abd949d891	DzIHcRqtrVQVbowfafzb	Autobahnfahrt	4	2025-03-16 19:24:34.298	\N	2025-03-16 19:24:34.298	\N	45
7ddf0ca9-6a61-4756-9c7d-945eddecbfe5	DzIHcRqtrVQVbowfafzb	Nachtfahrt	3	2025-03-16 19:24:58.933	\N	2025-03-16 19:24:58.933	\N	45
01a0ca08-0f9c-475a-8e84-15619c8b631a	JYLgAKxmslaNXTKNhVlt	Autobahnfahrt	3	2025-03-15 17:55:44.413	\N	2025-03-16 17:17:24.33	\N	0
0fc8d43a-320c-40b7-a63a-556ca4a6abc9	BvZvSNKaywLDnLEqyKNA	Schaltstunde	10	2025-03-16 16:58:47.43	\N	2025-03-16 17:17:24.33	\N	0
2a5ced7c-49ee-4506-99e8-80f032b198c0	BvZvSNKaywLDnLEqyKNA	Fehlstunde	0	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
2a6759cd-7811-41c6-824b-d72d107f106b	JYLgAKxmslaNXTKNhVlt	Theorie	12	2025-03-15 19:13:59.307	\N	2025-03-16 17:17:24.33	\N	0
2e6672b8-0633-4aa8-83c8-ad68045fdc41	BvZvSNKaywLDnLEqyKNA	Theorie	14	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
32c8fe8a-ba93-404b-bd4b-274f2ea13741	BvZvSNKaywLDnLEqyKNA	Autobahnfahrt	4	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
432cc732-4288-41fd-a278-d3e3fc73d4f7	JYLgAKxmslaNXTKNhVlt	Überlandfahrt	5	2025-03-15 18:24:20.078	\N	2025-03-16 17:17:24.33	\N	0
482768ff-2f50-47cd-98f4-5d1cd5a4046f	BvZvSNKaywLDnLEqyKNA	Überlandfahrt	5	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
0f045df8-7063-45b2-8539-444b512b2d6b	DzIHcRqtrVQVbowfafzb	Grundfahraufgabe	0	2025-03-16 19:57:56.359	\N	2025-03-16 19:57:56.359	\N	45
7ecaf83d-2945-48a7-974f-934c2ac489c9	BvZvSNKaywLDnLEqyKNA	Nachtfahrt	3	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
8283479f-a9a8-42b2-85a1-c387c09de8a6	JYLgAKxmslaNXTKNhVlt	Nachtfahrt	3	2025-03-15 18:25:42.238	\N	2025-03-16 17:17:24.33	\N	0
8cfe19e2-c641-4677-ad22-88ff3fe6ed1e	BvZvSNKaywLDnLEqyKNA	Grundfahraufgabe	0	2025-03-15 20:02:12.826	\N	2025-03-16 17:17:24.33	\N	0
eeccacc2-aa16-4960-8c3e-4f08a35de690	JYLgAKxmslaNXTKNhVlt	Fehlstunde	0	2025-03-15 18:16:37.347	\N	2025-03-16 17:17:24.33	\N	0
f151906d-3b31-4745-995b-4e1394912181	JYLgAKxmslaNXTKNhVlt	Grundfahraufgabe	2	2025-03-15 18:18:15.653	\N	2025-03-16 17:17:24.33	\N	0
03e09dd8-94df-4c17-b4f2-b3a361b3138f	APUZllZTmcDZwiLXaBMl	Autobahnfahrt	3	2025-03-15 19:52:47.872	\N	2025-03-16 18:11:28.248	\N	90
129e2599-cbfa-4600-8b6c-f4699878c738	APUZllZTmcDZwiLXaBMl	Grundfahraufgabe	2	2025-03-15 19:52:47.872	\N	2025-03-16 18:11:42.717	\N	90
f54ff553-4d19-4f44-b6e6-15e2d7e83c9f	APUZllZTmcDZwiLXaBMl	Übungsfahrt	3	2025-03-16 18:14:53.782	\N	2025-03-16 18:14:53.782	\N	90
216765e9-159b-45bb-b75a-466814cb7376	APUZllZTmcDZwiLXaBMl	Theorie	4	2025-03-15 19:52:47.872	\N	2025-03-16 18:22:12.107	\N	90
7544f8a1-5833-4c5b-bb3c-fb60fa3ab59f	nfUpxxXbHDnDuOmoEgTq	Theorie	10	2025-03-16 20:06:14.355	\N	2025-03-16 20:06:14.355	\N	90
e7b25ce4-1b57-49e4-946d-9f6115257ffb	nfUpxxXbHDnDuOmoEgTq	Übungsfahrt	1	2025-03-16 20:08:04.942	\N	2025-03-16 20:08:04.942	\N	90
df0593cb-90e7-430d-aba8-8ac4781b23ca	nfUpxxXbHDnDuOmoEgTq	Grundfahraufgabe	0	2025-03-16 20:09:06.483	\N	2025-03-16 20:09:06.483	\N	45
3888850e-be80-4ac7-94d8-e450d19f04fd	APUZllZTmcDZwiLXaBMl	Nachtfahrt	3	2025-03-15 19:52:47.872	2025-03-16 19:16:43.682	2025-03-16 19:16:43.722	2025-03-16 19:16:40.975	0
4fd59920-e449-4c6a-b6c3-246874ea2456	APUZllZTmcDZwiLXaBMl	Überlandfahrt	5	2025-03-15 19:52:47.872	2025-03-16 19:18:37.949	2025-03-16 19:18:37.995	2025-03-16 19:18:24.124	0
1f5ec716-f75a-4050-9cf9-b4e31b6a0e5d	jBFFwdNJbYMCeGkUNSeL	Theorie	16	2025-03-16 19:53:27.424	2025-03-26 21:55:52.684	2025-03-26 23:38:43.845	2025-03-26 23:38:43.845	90
6275da3c-88c7-451c-a5c8-cfa2c720da83	jBFFwdNJbYMCeGkUNSeL	Überlandfahrt	5	2025-03-16 19:53:27.424	2025-03-26 21:55:52.684	2025-03-26 23:38:43.845	2025-03-26 23:38:43.845	45
d0e56161-54c8-4b11-a039-f14f0412c1b8	jBFFwdNJbYMCeGkUNSeL	Autobahnfahrt	4	2025-03-16 19:53:27.424	2025-03-26 21:55:52.684	2025-03-26 23:38:43.845	2025-03-26 23:38:43.845	45
efe8afc1-1b42-4ec7-a905-b5bbee2e546d	jBFFwdNJbYMCeGkUNSeL	Nachtfahrt	3	2025-03-16 19:53:27.424	2025-03-26 21:55:52.684	2025-03-26 23:38:43.845	2025-03-26 23:38:43.845	45
e27b4f98-bb4e-4325-97bd-1b2960204941	jBFFwdNJbYMCeGkUNSeL	Grundfahraufgabe	0	2025-03-16 19:57:48.683	2025-03-26 21:55:52.684	2025-03-26 23:38:43.845	2025-03-26 23:38:43.845	45
4e1da71e-6806-4272-bc94-d93983151caa	beIhaTabaUhLfPvpEkHI	Theorie	16	2025-03-16 20:18:27.222	\N	2025-03-26 23:33:09.263	2025-03-26 23:33:09.262	90
99c6af4e-e27c-4e78-b608-53433dfeab87	beIhaTabaUhLfPvpEkHI	Überlandfahrt	5	2025-03-16 20:18:27.222	\N	2025-03-26 23:33:09.263	2025-03-26 23:33:09.262	45
d38ab8f1-7e1d-4591-9c7a-ef7c8ff72826	beIhaTabaUhLfPvpEkHI	Autobahnfahrt	4	2025-03-16 20:18:27.222	\N	2025-03-26 23:33:09.263	2025-03-26 23:33:09.262	45
2b4fd05c-b28f-4da0-b27f-45ed36327fe2	beIhaTabaUhLfPvpEkHI	Nachtfahrt	3	2025-03-16 20:18:27.222	\N	2025-03-26 23:33:09.263	2025-03-26 23:33:09.262	45
7cc41eb3-e7ff-4a9f-8ada-02df7ceae66e	beIhaTabaUhLfPvpEkHI	Grundfahraufgabe	0	2025-03-16 20:18:27.222	\N	2025-03-26 23:33:09.263	2025-03-26 23:33:09.262	45
\.


--
-- Data for Name: TrainingPayment; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TrainingPayment" (id, subject, price, class_id, student_id, created_at, deleted_at, archived_at, training_appointment_id) FROM stdin;
\.


--
-- Data for Name: TrainingProgress; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TrainingProgress" (id, mandatory_hours, completed_hours, created_at, deleted_at, student_id, class_id, archived_at, updated_at, type) FROM stdin;
557489f7-a335-4505-bbdb-5505b1713940	3	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Autobahnfahrt
8977bf4a-2499-43e5-831b-01118cc12963	12	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Theorie
0dac2bc6-f525-484e-94ca-624e34f8805c	5	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Überlandfahrt
1dd297b2-a417-484c-9087-5a015e26186e	3	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Nachtfahrt
a22f4491-f171-4db4-a3fe-682d2bb26864	0	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Fehlstunde
085091e2-4d4a-4ebe-8de8-050536acb145	2	0	2025-03-25 23:17:52.466	\N	3376445416	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.466	Grundfahraufgabe
2a9ddf95-40df-4939-b1ed-956791113572	16	0	2025-03-25 23:17:52.484	\N	3732147651	DzIHcRqtrVQVbowfafzb	\N	2025-03-25 23:17:52.484	Theorie
073709c9-ce95-457c-9cc3-f06b5df43b51	5	0	2025-03-25 23:17:52.484	\N	3732147651	DzIHcRqtrVQVbowfafzb	\N	2025-03-25 23:17:52.484	Überlandfahrt
2a8115d5-874a-427a-8cfd-63e86af061c8	4	0	2025-03-25 23:17:52.484	\N	3732147651	DzIHcRqtrVQVbowfafzb	\N	2025-03-25 23:17:52.484	Autobahnfahrt
f3d35d22-2d92-41db-8a47-da2456638e51	3	0	2025-03-25 23:17:52.484	\N	3732147651	DzIHcRqtrVQVbowfafzb	\N	2025-03-25 23:17:52.484	Nachtfahrt
9a817914-9425-45a5-873c-fa5b61c03304	0	0	2025-03-25 23:17:52.484	\N	3732147651	DzIHcRqtrVQVbowfafzb	\N	2025-03-25 23:17:52.484	Grundfahraufgabe
be7a0ffb-a9cf-4c7c-ab54-ec7dc231e398	16	0	2025-03-25 23:17:52.483	\N	4038842273	jBFFwdNJbYMCeGkUNSeL	\N	2025-03-25 23:17:52.483	Theorie
b45beba8-609b-487f-b83f-0bd85202c731	5	0	2025-03-25 23:17:52.483	\N	4038842273	jBFFwdNJbYMCeGkUNSeL	\N	2025-03-25 23:17:52.483	Überlandfahrt
feb58303-c43f-4def-84ff-0e96a60091c8	4	0	2025-03-25 23:17:52.483	\N	4038842273	jBFFwdNJbYMCeGkUNSeL	\N	2025-03-25 23:17:52.483	Autobahnfahrt
194a8f2a-e804-4eb8-887d-c57af05c5b86	3	0	2025-03-25 23:17:52.483	\N	4038842273	jBFFwdNJbYMCeGkUNSeL	\N	2025-03-25 23:17:52.483	Nachtfahrt
9e4639e3-7fa3-474c-99c1-26ba4a1fae01	0	0	2025-03-25 23:17:52.483	\N	4038842273	jBFFwdNJbYMCeGkUNSeL	\N	2025-03-25 23:17:52.483	Grundfahraufgabe
fd5409a8-1f51-47b5-94bb-c593777d9458	10	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Schaltstunde
a849d01c-d96f-495d-97fe-dc51a96a1ae7	3	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Autobahnfahrt
166be03c-96bc-4ce9-a75a-15da79657edb	0	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Fehlstunde
1dbe6183-78f6-49f3-b27e-3e2bc226ac93	12	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Theorie
979f43a2-a465-427f-b115-b93c13553274	5	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Überlandfahrt
d89cf720-f3fa-44b6-851f-29b1bf7ec154	3	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Nachtfahrt
ef0aa049-4311-4829-a164-b9dbf4403ec5	14	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Theorie
ea5de191-7d3b-435b-aad4-379182e1fee6	0	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Fehlstunde
9e54e888-1892-4708-b87c-a557852d5b49	2	0	2025-03-25 23:17:52.495	\N	2273739032	JYLgAKxmslaNXTKNhVlt	\N	2025-03-25 23:17:52.495	Grundfahraufgabe
812eac31-f875-42aa-ac86-e2cea370aa55	4	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Autobahnfahrt
71ada619-3b48-422f-8b59-ddf1714044a1	5	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Überlandfahrt
cc5aa676-3bed-4f21-adcf-0572e75e1a53	3	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Nachtfahrt
b2798cd8-6206-4871-90aa-7790a1c109f8	0	0	2025-03-25 23:17:52.494	\N	3054494757	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:17:52.494	Grundfahraufgabe
1cd82e21-b49e-4d65-b030-05e3281e754b	10	0	2025-03-25 23:17:52.494	\N	3054494757	nfUpxxXbHDnDuOmoEgTq	\N	2025-03-25 23:17:52.494	Theorie
500fd6f1-58bf-4eea-885c-427c21b19863	1	0	2025-03-25 23:17:52.494	\N	3054494757	nfUpxxXbHDnDuOmoEgTq	\N	2025-03-25 23:17:52.494	Übungsfahrt
0f94ac0b-03ed-47e0-810e-b2b633b47f6e	0	0	2025-03-25 23:17:52.494	\N	3054494757	nfUpxxXbHDnDuOmoEgTq	\N	2025-03-25 23:17:52.494	Grundfahraufgabe
80a6207d-b280-4390-b0fc-f0993172eb75	10	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Schaltstunde
8fba64c5-327b-4fff-be8a-aff9ffd15799	0	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Fehlstunde
bd6909bf-1cd2-4dcf-908b-058562e6e1b2	14	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Theorie
f0fe77be-8d15-4635-929f-9ab945042f6d	4	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Autobahnfahrt
cd0832b7-aeb8-4f67-9d29-ea2d3c21f0e5	5	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Überlandfahrt
7441bf66-2662-438f-84ce-8759ebaa98ab	3	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Nachtfahrt
de1a66d3-c621-417e-b0e6-b59a2c720b38	0	0	2025-03-25 23:28:58.416	\N	7070650475	BvZvSNKaywLDnLEqyKNA	\N	2025-03-25 23:28:58.416	Grundfahraufgabe
821b6354-15fd-4d30-a69d-8588644836d2	10	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Schaltstunde
006b8200-0a85-4d74-a7d7-f1b03db1ff53	0	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Fehlstunde
8e1f7dc3-175d-484f-912a-e627f9628762	14	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Theorie
30268cb0-0d1b-4757-8534-7fb4a54e881b	4	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Autobahnfahrt
11b1d2dc-6c46-412c-b3f9-7604b2af3b86	5	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Überlandfahrt
6de845dc-98d3-411d-b738-c63f064f1e67	3	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Nachtfahrt
8f3b1a73-2ed5-419f-901d-b67fc65254e6	0	0	2025-03-26 21:55:03.862	\N	4038842273	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 21:55:03.862	Grundfahraufgabe
b6601b66-e206-47f9-b080-5edf16e410ae	16	0	2025-03-26 23:32:37.344	\N	3732147651	beIhaTabaUhLfPvpEkHI	\N	2025-03-26 23:37:36.058	Theorie
89c9e52b-cc7e-4956-ac36-bc11560850ac	5	0	2025-03-26 23:32:37.344	\N	3732147651	beIhaTabaUhLfPvpEkHI	\N	2025-03-26 23:37:36.058	Überlandfahrt
625d76ce-3671-4de7-85db-341463ac6f03	4	0	2025-03-26 23:32:37.344	\N	3732147651	beIhaTabaUhLfPvpEkHI	\N	2025-03-26 23:37:36.058	Autobahnfahrt
8afbe879-b845-4e80-9196-91393cc8e6f3	3	0	2025-03-26 23:32:37.344	\N	3732147651	beIhaTabaUhLfPvpEkHI	\N	2025-03-26 23:37:36.058	Nachtfahrt
a9aa7152-6851-4473-b98e-1408aa5eb783	0	0	2025-03-26 23:32:37.344	\N	3732147651	beIhaTabaUhLfPvpEkHI	\N	2025-03-26 23:37:36.058	Grundfahraufgabe
4a3c511e-8b38-42f7-a41b-c66372a36ca5	3	0	2025-03-26 23:42:14.492	\N	3732147651	APUZllZTmcDZwiLXaBMl	\N	2025-03-26 23:42:14.492	Autobahnfahrt
58c6963a-8054-4665-b60f-ca628ddc26c1	2	0	2025-03-26 23:42:14.492	\N	3732147651	APUZllZTmcDZwiLXaBMl	\N	2025-03-26 23:42:14.492	Grundfahraufgabe
51df8f16-5d02-4d10-8eb0-7f8c92036a11	3	0	2025-03-26 23:42:14.492	\N	3732147651	APUZllZTmcDZwiLXaBMl	\N	2025-03-26 23:42:14.492	Übungsfahrt
ab358f59-2fdd-42db-9742-0e1315115452	4	0	2025-03-26 23:42:14.492	\N	3732147651	APUZllZTmcDZwiLXaBMl	\N	2025-03-26 23:42:14.492	Theorie
d07bb440-f841-4e91-a7ce-06bdb368bc4b	3	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Autobahnfahrt
392a2a18-428f-462c-8533-6cef9c269185	12	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Theorie
53e04016-9c8f-40d4-9941-8e56c66350a4	5	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Überlandfahrt
7426d9ac-82a0-40cf-a670-aed2d61e909e	3	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Nachtfahrt
793498b5-acf1-46f1-8c51-4afbfbfaafcc	0	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Fehlstunde
eac76724-0dcb-41a2-af76-6aaab36ef09d	2	0	2025-03-26 23:47:33.055	\N	3732147651	JYLgAKxmslaNXTKNhVlt	\N	2025-03-26 23:47:33.055	Grundfahraufgabe
31a1e75a-8010-4257-912b-0d15c4587096	10	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Schaltstunde
69b3b4a0-0c20-4ac1-8670-ec70d61b3f5d	0	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Fehlstunde
342f1702-d58c-43d2-867b-2bf7836c7155	14	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Theorie
26e9d564-d08a-45ca-85a7-a48bc25ddd0d	4	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Autobahnfahrt
98ce7960-351e-482c-96d0-b9774a335901	5	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Überlandfahrt
445b5a70-5ac7-4ea8-946c-cbd04956452c	3	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Nachtfahrt
40ea3482-1c05-418c-919e-351862d81ff6	0	0	2025-03-26 23:48:20.89	\N	3732147651	BvZvSNKaywLDnLEqyKNA	\N	2025-03-26 23:48:20.89	Grundfahraufgabe
\.


--
-- Data for Name: Tuv; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Tuv" (id, name, city, postcode, description, created_at, deleted_at, archived_at, address, is_active, country) FROM stdin;
mKlSfgLLsvcOxoWvMPgw	DEKRA Automobil GmbH Kfz-Prüfstelle Arnstadt	Arnstadt	99310	\N	2024-10-11 14:08:16.93	\N	\N	Ichtershäuser Straße 7,	t	Deutschland
XFwBsdiZTaPlqRNDpEoK	DEKRA Automobil GmbH Erfurt	Erfurt	99092	\N	2024-03-08 07:04:37.755	\N	\N	St.-Christophorus-Straße 3	t	Deutschland
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."User" (id, first_name, last_name, middle_name, email, password, created_at, deleted_at, archived_at) FROM stdin;
9261164995	Benjamin	Anthony	Ehis	admin@ba-bildungsakademie.de	$2b$10$TjK7Gho85mHOztxHzXrryOA9tk4plItuoA.OmBKUbz4Oi31Ahjauy	2024-03-08 05:22:21.63	\N	\N
7590587935	Kingsley	Diala	C.	dialakingsley2@gmail.com	$2b$10$k3HjquaYwTc7BYWQp5gyYetztonLtkwZg830CQ7jjPdzcupXJDB/.	2024-03-08 05:23:06.418	\N	\N
\.


--
-- Data for Name: UserRole; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."UserRole" (user_id, role_id, deleted_at, id, archived_at) FROM stdin;
\.


--
-- Data for Name: Vehicle; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."Vehicle" (id, name, license_plate, chassis_no, transmission, status, created_at, deleted_at, archived_at) FROM stdin;
46460	Ford Focus (blau grau) 676	EF BA 676		Schaltung	Aktiv	2024-04-17 17:10:57.235	\N	\N
03480	Ford Focus Schalter 161	EF BA 161	15	Schaltung	Aktiv	2024-04-17 17:39:26.34	\N	\N
87126	Ford Focus Weiß	 EF BA 616	13	Automatik	Aktiv	2024-04-17 17:41:18.87	\N	\N
79219	Ford Kuga	 EF BA 185	03	Automatik	Aktiv	2024-04-17 17:43:01.162	\N	\N
42767	Ford Kuga Hybrid	EF BA 242		Automatik	Aktiv	2024-04-17 17:43:55.476	\N	\N
43189	Honda	 EF CU 47		Schaltung	Aktiv	2024-04-17 17:44:38.06	\N	\N
19668	IVECO, 1A3C	EF BA 923	16	Automatik	Aktiv	2024-04-17 17:46:07.228	\N	\N
76780	Ford Focus (blau-grau) 382	 EF BA 382	07	Schaltung	Aktiv	2024-04-17 17:13:48.895	\N	\N
97328	Ford Focus (rot)	EF BA 832		Schaltung	Aktiv	2024-04-17 17:36:22.818	\N	\N
88442	Anhänger	BF II 4711		Automatik	Aktiv	2024-04-17 17:06:49.012	\N	\N
31252	Ford Focus (schwarz) 636	EF BA 636		Automatik	Aktiv	2024-04-17 17:37:36.054	\N	\N
86218	Anhänger BE	EF BA 45		Schaltung	Aktiv	2024-04-17 17:09:29.067	\N	\N
35923	Ford Focus (hellblau)	EF BA 646		Automatik	Beschädigt	2024-04-17 17:29:04.594	\N	\N
21544	Ford Focus (schwarz) 686	EF BA 686		Schaltung	Archiviert	2024-04-17 17:38:17.071	\N	\N
70070	Ford Focus 626	EF BA 626		Schaltung	Reserviert	2024-04-17 17:38:42.69	\N	\N
54963	Honda A1	EF CU 47		Schaltung	Inaktiv	2024-04-17 17:45:18.814	\N	\N
22603	Ford Focus (schwarz) 414	 EF BA 414		Automatik	In Wartung	2024-04-17 17:36:59.293	\N	\N
\.


--
-- Data for Name: _BenefactorToStudent; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_BenefactorToStudent" ("A", "B") FROM stdin;
6605841196	2273739032
7250586867	3376445416
6413460909	3732147651
6605841196	4038842273
6605841196	7552060043
2614767938	3054494757
2614767938	0435116988
2614767938	7076300391
6605841196	0341527678
6605841196	7070650475
\.


--
-- Data for Name: _ClassToDrivingInstructor; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_ClassToDrivingInstructor" ("A", "B") FROM stdin;
oXnbPdcRKwIKSDMmvhrT	0938560913
lFAahMrJgJiNjdxUYmVY	0938560913
oVrfFIcaWXePgeGMABLy	0938560913
NGPoxFwYoVrCAkswtKuk	0938560913
JYLgAKxmslaNXTKNhVlt	9396757055
aizFtKfywQakZhLyjYXp	9396757055
NXLWzFHVSidWvPerrsPb	9396757055
fHUiizpVJAmblMMGmTtg	9396757055
BvZvSNKaywLDnLEqyKNA	9396757055
NsCVorLYIDQwWhFHIiCh	5947081708
jBFFwdNJbYMCeGkUNSeL	5947081708
DzIHcRqtrVQVbowfafzb	5947081708
beIhaTabaUhLfPvpEkHI	5947081708
JYLgAKxmslaNXTKNhVlt	5947081708
uriYLiQZMKXZwAxBsPqs	5947081708
aizFtKfywQakZhLyjYXp	5947081708
NGPoxFwYoVrCAkswtKuk	5947081708
qQKIOamjkkuzINnFGKEw	5947081708
jEuREKMZHhSHsurOyFHf	5947081708
oSVgGrMEKvwYZpHIeIpl	5947081708
APUZllZTmcDZwiLXaBMl	5947081708
yspFWqpQziuigbyNZAzZ	5947081708
NXLWzFHVSidWvPerrsPb	5947081708
fHUiizpVJAmblMMGmTtg	5947081708
BvZvSNKaywLDnLEqyKNA	5947081708
JYLgAKxmslaNXTKNhVlt	9268107676
uriYLiQZMKXZwAxBsPqs	9268107676
fHUiizpVJAmblMMGmTtg	9268107676
BvZvSNKaywLDnLEqyKNA	9268107676
JYLgAKxmslaNXTKNhVlt	7594311379
fHUiizpVJAmblMMGmTtg	7594311379
BvZvSNKaywLDnLEqyKNA	7594311379
NXLWzFHVSidWvPerrsPb	9268107676
aizFtKfywQakZhLyjYXp	9268107676
NsCVorLYIDQwWhFHIiCh	4691367592
jBFFwdNJbYMCeGkUNSeL	4691367592
DzIHcRqtrVQVbowfafzb	4691367592
beIhaTabaUhLfPvpEkHI	4691367592
JYLgAKxmslaNXTKNhVlt	4691367592
jEuREKMZHhSHsurOyFHf	4691367592
oSVgGrMEKvwYZpHIeIpl	4691367592
APUZllZTmcDZwiLXaBMl	4691367592
NsCVorLYIDQwWhFHIiCh	8864917582
jBFFwdNJbYMCeGkUNSeL	8864917582
DzIHcRqtrVQVbowfafzb	8864917582
qQKIOamjkkuzINnFGKEw	8864917582
jEuREKMZHhSHsurOyFHf	8864917582
oSVgGrMEKvwYZpHIeIpl	8864917582
\.


--
-- Data for Name: _ClassToStudent; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_ClassToStudent" ("A", "B") FROM stdin;
JYLgAKxmslaNXTKNhVlt	3376445416
JYLgAKxmslaNXTKNhVlt	2273739032
iOMlUdBsJWXPHJXUtfZR	7552060043
nfUpxxXbHDnDuOmoEgTq	7552060043
nfUpxxXbHDnDuOmoEgTq	3054494757
rWenvVSFgXRNyyDwZQNq	0435116988
qSvSxfGKQfKfguwUHavm	0435116988
rWenvVSFgXRNyyDwZQNq	7076300391
qSvSxfGKQfKfguwUHavm	7076300391
BvZvSNKaywLDnLEqyKNA	3054494757
BvZvSNKaywLDnLEqyKNA	0341527678
BvZvSNKaywLDnLEqyKNA	7070650475
BvZvSNKaywLDnLEqyKNA	4038842273
DzIHcRqtrVQVbowfafzb	3732147651
APUZllZTmcDZwiLXaBMl	3732147651
BvZvSNKaywLDnLEqyKNA	3732147651
JYLgAKxmslaNXTKNhVlt	3732147651
beIhaTabaUhLfPvpEkHI	3732147651
\.


--
-- Data for Name: _ClassToTrainingCourse; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_ClassToTrainingCourse" ("A", "B") FROM stdin;
NsCVorLYIDQwWhFHIiCh	3214179566
jBFFwdNJbYMCeGkUNSeL	3214179566
DzIHcRqtrVQVbowfafzb	3214179566
beIhaTabaUhLfPvpEkHI	3214179566
JYLgAKxmslaNXTKNhVlt	3214179566
aizFtKfywQakZhLyjYXp	3214179566
NGPoxFwYoVrCAkswtKuk	1110711694
qQKIOamjkkuzINnFGKEw	1110711694
jEuREKMZHhSHsurOyFHf	1110711694
oSVgGrMEKvwYZpHIeIpl	1110711694
LnAJRbvFQNdyoEWANDxn	1110711694
jXUHGKqGQbEGbFNumZPC	1110711694
loUOifuCINHbxiCkffgN	1110711694
oXnbPdcRKwIKSDMmvhrT	1110711694
NGPoxFwYoVrCAkswtKuk	6788821218
jEuREKMZHhSHsurOyFHf	6788821218
oSVgGrMEKvwYZpHIeIpl	6788821218
jXUHGKqGQbEGbFNumZPC	6788821218
oXnbPdcRKwIKSDMmvhrT	6788821218
NGPoxFwYoVrCAkswtKuk	3992218084
qQKIOamjkkuzINnFGKEw	3992218084
jEuREKMZHhSHsurOyFHf	3992218084
oSVgGrMEKvwYZpHIeIpl	3992218084
NGPoxFwYoVrCAkswtKuk	3693160375
qQKIOamjkkuzINnFGKEw	3693160375
jEuREKMZHhSHsurOyFHf	3693160375
oSVgGrMEKvwYZpHIeIpl	3693160375
jXUHGKqGQbEGbFNumZPC	0902307646
loUOifuCINHbxiCkffgN	0902307646
fTTLICcFHDXzTWaAUycm	0902307646
lFAahMrJgJiNjdxUYmVY	0902307646
NsCVorLYIDQwWhFHIiCh	8154215748
jBFFwdNJbYMCeGkUNSeL	8154215748
DzIHcRqtrVQVbowfafzb	8154215748
beIhaTabaUhLfPvpEkHI	8154215748
APUZllZTmcDZwiLXaBMl	8154215748
yspFWqpQziuigbyNZAzZ	8154215748
\.


--
-- Data for Name: _ClassToVehicle; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_ClassToVehicle" ("A", "B") FROM stdin;
NGPoxFwYoVrCAkswtKuk	88442
jEuREKMZHhSHsurOyFHf	88442
JYLgAKxmslaNXTKNhVlt	46460
BvZvSNKaywLDnLEqyKNA	46460
JYLgAKxmslaNXTKNhVlt	76780
BvZvSNKaywLDnLEqyKNA	76780
NXLWzFHVSidWvPerrsPb	35923
BvZvSNKaywLDnLEqyKNA	35923
JYLgAKxmslaNXTKNhVlt	97328
BvZvSNKaywLDnLEqyKNA	97328
JYLgAKxmslaNXTKNhVlt	22603
NXLWzFHVSidWvPerrsPb	22603
BvZvSNKaywLDnLEqyKNA	22603
JYLgAKxmslaNXTKNhVlt	31252
uriYLiQZMKXZwAxBsPqs	31252
NXLWzFHVSidWvPerrsPb	31252
JYLgAKxmslaNXTKNhVlt	21544
BvZvSNKaywLDnLEqyKNA	21544
JYLgAKxmslaNXTKNhVlt	70070
BvZvSNKaywLDnLEqyKNA	70070
JYLgAKxmslaNXTKNhVlt	03480
aizFtKfywQakZhLyjYXp	03480
fHUiizpVJAmblMMGmTtg	03480
BvZvSNKaywLDnLEqyKNA	03480
JYLgAKxmslaNXTKNhVlt	87126
aizFtKfywQakZhLyjYXp	87126
NXLWzFHVSidWvPerrsPb	87126
fHUiizpVJAmblMMGmTtg	87126
BvZvSNKaywLDnLEqyKNA	87126
JYLgAKxmslaNXTKNhVlt	79219
aizFtKfywQakZhLyjYXp	79219
NXLWzFHVSidWvPerrsPb	79219
fHUiizpVJAmblMMGmTtg	79219
BvZvSNKaywLDnLEqyKNA	79219
JYLgAKxmslaNXTKNhVlt	42767
aizFtKfywQakZhLyjYXp	42767
NXLWzFHVSidWvPerrsPb	42767
fHUiizpVJAmblMMGmTtg	42767
BvZvSNKaywLDnLEqyKNA	42767
jBFFwdNJbYMCeGkUNSeL	43189
fHUiizpVJAmblMMGmTtg	43189
jBFFwdNJbYMCeGkUNSeL	54963
jEuREKMZHhSHsurOyFHf	19668
oSVgGrMEKvwYZpHIeIpl	19668
\.


--
-- Data for Name: _DrivingInstructorToStudent; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_DrivingInstructorToStudent" ("A", "B") FROM stdin;
0938560913	3732147651
7594311379	3376445416
9268107676	2273739032
9396757055	4038842273
5947081708	7552060043
0938560913	3054494757
5947081708	0435116988
7594311379	0435116988
5947081708	7076300391
7594311379	7076300391
5947081708	3054494757
9268107676	0341527678
9268107676	7070650475
\.


--
-- Data for Name: _DrivingInstructorToVehicle; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_DrivingInstructorToVehicle" ("A", "B") FROM stdin;
0938560913	76780
0938560913	35923
0938560913	97328
9396757055	46460
9396757055	35923
9396757055	22603
9396757055	31252
9396757055	70070
9396757055	03480
9396757055	79219
5947081708	46460
5947081708	76780
5947081708	35923
5947081708	97328
5947081708	22603
5947081708	31252
5947081708	21544
5947081708	70070
5947081708	03480
5947081708	87126
5947081708	79219
5947081708	42767
5947081708	43189
5947081708	54963
5947081708	19668
5947081708	88442
9268107676	46460
9268107676	35923
7594311379	21544
7594311379	03480
4691367592	79219
4691367592	43189
4691367592	54963
4691367592	19668
8864917582	46460
8864917582	97328
8864917582	22603
8864917582	31252
8864917582	76780
5947081708	86218
\.


--
-- Data for Name: _ImageToUser; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_ImageToUser" ("B", "A") FROM stdin;
\.


--
-- Data for Name: _InvoiceToOrder; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_InvoiceToOrder" ("A", "B") FROM stdin;
\.


--
-- Data for Name: _StudentPaymentMethodToTrainingPayment; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_StudentPaymentMethodToTrainingPayment" ("A", "B") FROM stdin;
\.


--
-- Data for Name: _StudentToStudentPaymentMethod; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_StudentToStudentPaymentMethod" ("A", "B") FROM stdin;
3732147651	145266325995763126847024019964
4038842273	145266325995763126847024019964
3376445416	659609989629131952450642248245
2273739032	659609989629131952450642248245
7552060043	121195814431656564101234567890
3054494757	552047667678217090249727432225
0435116988	552047667678217090249727432225
7076300391	552047667678217090249727432225
0341527678	145266325995763126847024019964
7070650475	552047667678217090249727432225
\.


--
-- Data for Name: _StudentToTestPlanner; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_StudentToTestPlanner" ("A", "B") FROM stdin;
3732147651	43834892348345
3376445416	603294284960236
4038842273	SknAVZcEhYkcpxKYAuNJ
4038842273	jglBwotgPYlEGfryHrgj
2273739032	jglBwotgPYlEGfryHrgj
3376445416	SknAVZcEhYkcpxKYAuNJ
2273739032	YoVhQKDpThmwwUswxzts
3732147651	603294284960236
4038842273	SyAadLTAAhXyUGDRCnQW
3054494757	AfoAjNvVcFgINwZMQPmW
3054494757	ndaOxjiLCEThSuyxLwNh
3376445416	zjNsUGaOwAznLQadiHNh
2273739032	zjNsUGaOwAznLQadiHNh
\.


--
-- Data for Name: _StudentToTrainingCourse; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_StudentToTrainingCourse" ("A", "B") FROM stdin;
3732147651	3992218084
4038842273	3693160375
3376445416	3693160375
2273739032	3693160375
7552060043	6788821218
3054494757	3992218084
0435116988	3992218084
7076300391	3992218084
0341527678	3992218084
7070650475	3992218084
\.


--
-- Data for Name: _StudentToTuv; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."_StudentToTuv" ("A", "B") FROM stdin;
3732147651	XFwBsdiZTaPlqRNDpEoK
4038842273	XFwBsdiZTaPlqRNDpEoK
3376445416	XFwBsdiZTaPlqRNDpEoK
2273739032	XFwBsdiZTaPlqRNDpEoK
7552060043	XFwBsdiZTaPlqRNDpEoK
0435116988	XFwBsdiZTaPlqRNDpEoK
7076300391	XFwBsdiZTaPlqRNDpEoK
3054494757	mKlSfgLLsvcOxoWvMPgw
0341527678	XFwBsdiZTaPlqRNDpEoK
7070650475	XFwBsdiZTaPlqRNDpEoK
\.


--
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public._prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) FROM stdin;
ad27915e-4796-40c5-9c44-b5a73d98cdf5	0a794503d21fc57b2655807ee639c6ae670af3cb53193dc83d0a6df8f2285db7	2025-03-23 22:43:07.346602+01	20250323211440_baseline	A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20250323211440_baseline\n\nDatabase error code: 42710\n\nDatabase error:\nERROR: type "Day" already exists\n\nDbError { severity: "ERROR", parsed_severity: Some(Error), code: SqlState(E42710), message: "type \\"Day\\" already exists", detail: None, hint: None, position: None, where_: None, schema: None, table: None, column: None, datatype: None, constraint: None, file: Some("typecmds.c"), line: Some(1169), routine: Some("DefineEnum") }\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name="20250323211440_baseline"\n             at schema-engine/connectors/sql-schema-connector/src/apply_migration.rs:106\n   1: schema_core::commands::apply_migrations::Applying migration\n           with migration_name="20250323211440_baseline"\n             at schema-engine/core/src/commands/apply_migrations.rs:91\n   2: schema_core::state::ApplyMigrations\n             at schema-engine/core/src/state.rs:225	\N	2025-03-23 22:41:39.349354+01	0
\.


--
-- Name: Availability_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Availability_id_seq"', 49, true);


--
-- Name: Invoice_invoice_number_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Invoice_invoice_number_seq"', 1, false);


--
-- Name: PriceListItem_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PriceListItem_id_seq"', 6, true);


--
-- Name: AuditLog AuditLog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_pkey" PRIMARY KEY (id);


--
-- Name: Availability Availability_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Availability"
    ADD CONSTRAINT "Availability_pkey" PRIMARY KEY (id);


--
-- Name: Benefactor Benefactor_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Benefactor"
    ADD CONSTRAINT "Benefactor_pkey" PRIMARY KEY (id);


--
-- Name: Branch Branch_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Branch"
    ADD CONSTRAINT "Branch_pkey" PRIMARY KEY (id);


--
-- Name: Class Class_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Class"
    ADD CONSTRAINT "Class_pkey" PRIMARY KEY (id);


--
-- Name: DrivingInstructor DrivingInstructor_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DrivingInstructor"
    ADD CONSTRAINT "DrivingInstructor_pkey" PRIMARY KEY (id);


--
-- Name: Image Image_new_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Image"
    ADD CONSTRAINT "Image_new_id_key" UNIQUE (id);


--
-- Name: Image Image_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Image"
    ADD CONSTRAINT "Image_pkey" PRIMARY KEY (id);


--
-- Name: Invoice Invoice_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Invoice"
    ADD CONSTRAINT "Invoice_pkey" PRIMARY KEY (id);


--
-- Name: Order Order_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_pkey" PRIMARY KEY (id);


--
-- Name: PasswordResetToken PasswordResetToken_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PasswordResetToken"
    ADD CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY (id);


--
-- Name: Permission Permission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Permission"
    ADD CONSTRAINT "Permission_pkey" PRIMARY KEY (id);


--
-- Name: PriceListEntryType PriceListEntryType_new_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListEntryType"
    ADD CONSTRAINT "PriceListEntryType_new_id_key" UNIQUE (id);


--
-- Name: PriceListEntryType PriceListEntryType_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListEntryType"
    ADD CONSTRAINT "PriceListEntryType_pkey" PRIMARY KEY (id);


--
-- Name: PriceListItem PriceListItem_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListItem"
    ADD CONSTRAINT "PriceListItem_pkey" PRIMARY KEY (id);


--
-- Name: PriceList PriceList_new_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceList"
    ADD CONSTRAINT "PriceList_new_id_key" UNIQUE (id);


--
-- Name: PriceList PriceList_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceList"
    ADD CONSTRAINT "PriceList_pkey" PRIMARY KEY (id);


--
-- Name: RolePermission RolePermission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_pkey" PRIMARY KEY (id);


--
-- Name: Role Role_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Role"
    ADD CONSTRAINT "Role_pkey" PRIMARY KEY (id);


--
-- Name: StudentPaymentMethod StudentPaymentMethod_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."StudentPaymentMethod"
    ADD CONSTRAINT "StudentPaymentMethod_pkey" PRIMARY KEY (id);


--
-- Name: Student Student_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Student"
    ADD CONSTRAINT "Student_pkey" PRIMARY KEY (id);


--
-- Name: TaxRate TaxRate_new_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TaxRate"
    ADD CONSTRAINT "TaxRate_new_id_key" UNIQUE (id);


--
-- Name: TaxRate TaxRate_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TaxRate"
    ADD CONSTRAINT "TaxRate_pkey" PRIMARY KEY (id);


--
-- Name: TestPlanner TestPlanner_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TestPlanner"
    ADD CONSTRAINT "TestPlanner_pkey" PRIMARY KEY (id);


--
-- Name: Theme Theme_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Theme"
    ADD CONSTRAINT "Theme_pkey" PRIMARY KEY (id);


--
-- Name: Ticket Ticket_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Ticket"
    ADD CONSTRAINT "Ticket_pkey" PRIMARY KEY (id);


--
-- Name: TrainingAppointment TrainingAppointment_new_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_new_id_key" UNIQUE (id);


--
-- Name: TrainingAppointment TrainingAppointment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY (id);


--
-- Name: TrainingCourse TrainingCourse_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingCourse"
    ADD CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY (id);


--
-- Name: TrainingHours TrainingHours_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingHours"
    ADD CONSTRAINT "TrainingHours_pkey" PRIMARY KEY (id);


--
-- Name: TrainingPayment TrainingPayment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingPayment"
    ADD CONSTRAINT "TrainingPayment_pkey" PRIMARY KEY (id);


--
-- Name: TrainingProgress TrainingProgress_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingProgress"
    ADD CONSTRAINT "TrainingProgress_pkey" PRIMARY KEY (id);


--
-- Name: Tuv Tuv_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Tuv"
    ADD CONSTRAINT "Tuv_pkey" PRIMARY KEY (id);


--
-- Name: UserRole UserRole_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: Vehicle Vehicle_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Vehicle"
    ADD CONSTRAINT "Vehicle_pkey" PRIMARY KEY (id);


--
-- Name: _BenefactorToStudent _BenefactorToStudent_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_BenefactorToStudent"
    ADD CONSTRAINT "_BenefactorToStudent_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _ClassToDrivingInstructor _ClassToDrivingInstructor_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToDrivingInstructor"
    ADD CONSTRAINT "_ClassToDrivingInstructor_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _ClassToStudent _ClassToStudent_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToStudent"
    ADD CONSTRAINT "_ClassToStudent_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _ClassToTrainingCourse _ClassToTrainingCourse_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToTrainingCourse"
    ADD CONSTRAINT "_ClassToTrainingCourse_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _ClassToVehicle _ClassToVehicle_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToVehicle"
    ADD CONSTRAINT "_ClassToVehicle_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _DrivingInstructorToStudent _DrivingInstructorToStudent_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToStudent"
    ADD CONSTRAINT "_DrivingInstructorToStudent_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _DrivingInstructorToVehicle _DrivingInstructorToVehicle_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToVehicle"
    ADD CONSTRAINT "_DrivingInstructorToVehicle_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _ImageToUser _ImageToUser_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ImageToUser"
    ADD CONSTRAINT "_ImageToUser_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _InvoiceToOrder _InvoiceToOrder_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_InvoiceToOrder"
    ADD CONSTRAINT "_InvoiceToOrder_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _StudentPaymentMethodToTrainingPayment _StudentPaymentMethodToTrainingPayment_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentPaymentMethodToTrainingPayment"
    ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _StudentToStudentPaymentMethod _StudentToStudentPaymentMethod_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToStudentPaymentMethod"
    ADD CONSTRAINT "_StudentToStudentPaymentMethod_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _StudentToTestPlanner _StudentToTestPlanner_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTestPlanner"
    ADD CONSTRAINT "_StudentToTestPlanner_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _StudentToTrainingCourse _StudentToTrainingCourse_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTrainingCourse"
    ADD CONSTRAINT "_StudentToTrainingCourse_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _StudentToTuv _StudentToTuv_AB_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTuv"
    ADD CONSTRAINT "_StudentToTuv_AB_pkey" PRIMARY KEY ("A", "B");


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: Benefactor_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Benefactor_email_key" ON public."Benefactor" USING btree (email);


--
-- Name: Branch_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Branch_name_key" ON public."Branch" USING btree (name);


--
-- Name: Class_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Class_name_key" ON public."Class" USING btree (name);


--
-- Name: DrivingInstructor_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "DrivingInstructor_email_key" ON public."DrivingInstructor" USING btree (email);


--
-- Name: Image_app_url_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Image_app_url_key" ON public."Image" USING btree (app_url);


--
-- Name: Image_file_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Image_file_hash_key" ON public."Image" USING btree (file_hash);


--
-- Name: Image_url_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Image_url_key" ON public."Image" USING btree (url);


--
-- Name: Invoice_invoice_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Invoice_invoice_number_key" ON public."Invoice" USING btree (invoice_number);


--
-- Name: Order_order_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Order_order_number_key" ON public."Order" USING btree (order_number);


--
-- Name: PasswordResetToken_token_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PasswordResetToken_token_key" ON public."PasswordResetToken" USING btree (token);


--
-- Name: Permission_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Permission_name_key" ON public."Permission" USING btree (name);


--
-- Name: PriceListEntryType_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PriceListEntryType_name_key" ON public."PriceListEntryType" USING btree (name);


--
-- Name: PriceListItem_entry_type_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "PriceListItem_entry_type_id_idx" ON public."PriceListItem" USING btree (entry_type_id);


--
-- Name: PriceListItem_price_list_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "PriceListItem_price_list_id_idx" ON public."PriceListItem" USING btree (price_list_id);


--
-- Name: PriceListItem_tax_rate_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "PriceListItem_tax_rate_id_idx" ON public."PriceListItem" USING btree (tax_rate_id);


--
-- Name: Role_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Role_name_key" ON public."Role" USING btree (name);


--
-- Name: StudentPaymentMethod_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "StudentPaymentMethod_name_key" ON public."StudentPaymentMethod" USING btree (name);


--
-- Name: Student_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Student_email_key" ON public."Student" USING btree (email);


--
-- Name: Theme_user_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Theme_user_id_key" ON public."Theme" USING btree (user_id);


--
-- Name: Tuv_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Tuv_name_key" ON public."Tuv" USING btree (name);


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: Vehicle_license_plate_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Vehicle_license_plate_key" ON public."Vehicle" USING btree (license_plate);


--
-- Name: Vehicle_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Vehicle_name_key" ON public."Vehicle" USING btree (name);


--
-- Name: _BenefactorToStudent_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_BenefactorToStudent_B_index" ON public."_BenefactorToStudent" USING btree ("B");


--
-- Name: _ClassToDrivingInstructor_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_ClassToDrivingInstructor_B_index" ON public."_ClassToDrivingInstructor" USING btree ("B");


--
-- Name: _ClassToStudent_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_ClassToStudent_B_index" ON public."_ClassToStudent" USING btree ("B");


--
-- Name: _ClassToTrainingCourse_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_ClassToTrainingCourse_B_index" ON public."_ClassToTrainingCourse" USING btree ("B");


--
-- Name: _ClassToVehicle_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_ClassToVehicle_B_index" ON public."_ClassToVehicle" USING btree ("B");


--
-- Name: _DrivingInstructorToStudent_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_DrivingInstructorToStudent_B_index" ON public."_DrivingInstructorToStudent" USING btree ("B");


--
-- Name: _DrivingInstructorToVehicle_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_DrivingInstructorToVehicle_B_index" ON public."_DrivingInstructorToVehicle" USING btree ("B");


--
-- Name: _ImageToUser_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_ImageToUser_B_index" ON public."_ImageToUser" USING btree ("B");


--
-- Name: _InvoiceToOrder_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_InvoiceToOrder_B_index" ON public."_InvoiceToOrder" USING btree ("B");


--
-- Name: _StudentPaymentMethodToTrainingPayment_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_StudentPaymentMethodToTrainingPayment_B_index" ON public."_StudentPaymentMethodToTrainingPayment" USING btree ("B");


--
-- Name: _StudentToStudentPaymentMethod_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_StudentToStudentPaymentMethod_B_index" ON public."_StudentToStudentPaymentMethod" USING btree ("B");


--
-- Name: _StudentToTestPlanner_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_StudentToTestPlanner_B_index" ON public."_StudentToTestPlanner" USING btree ("B");


--
-- Name: _StudentToTrainingCourse_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_StudentToTrainingCourse_B_index" ON public."_StudentToTrainingCourse" USING btree ("B");


--
-- Name: _StudentToTuv_B_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "_StudentToTuv_B_index" ON public."_StudentToTuv" USING btree ("B");


--
-- Name: AuditLog AuditLog_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Availability Availability_instructor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Availability"
    ADD CONSTRAINT "Availability_instructor_id_fkey" FOREIGN KEY (instructor_id) REFERENCES public."DrivingInstructor"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Availability Availability_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Availability"
    ADD CONSTRAINT "Availability_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Benefactor Benefactor_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Benefactor"
    ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Benefactor Benefactor_payment_method_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Benefactor"
    ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY (payment_method_id) REFERENCES public."StudentPaymentMethod"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: DrivingInstructor DrivingInstructor_branch_Id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DrivingInstructor"
    ADD CONSTRAINT "DrivingInstructor_branch_Id_fkey" FOREIGN KEY ("branch_Id") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: DrivingInstructor DrivingInstructor_image_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DrivingInstructor"
    ADD CONSTRAINT "DrivingInstructor_image_id_fkey" FOREIGN KEY (image_id) REFERENCES public."Image"(id) ON DELETE SET NULL;


--
-- Name: Invoice Invoice_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Invoice"
    ADD CONSTRAINT "Invoice_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Order Order_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PasswordResetToken PasswordResetToken_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PasswordResetToken"
    ADD CONSTRAINT "PasswordResetToken_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PriceListItem PriceListItem_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListItem"
    ADD CONSTRAINT "PriceListItem_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PriceListItem PriceListItem_entry_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListItem"
    ADD CONSTRAINT "PriceListItem_entry_type_id_fkey" FOREIGN KEY (entry_type_id) REFERENCES public."PriceListEntryType"(id);


--
-- Name: PriceListItem PriceListItem_price_list_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListItem"
    ADD CONSTRAINT "PriceListItem_price_list_id_fkey" FOREIGN KEY (price_list_id) REFERENCES public."PriceList"(id);


--
-- Name: PriceListItem PriceListItem_tax_rate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PriceListItem"
    ADD CONSTRAINT "PriceListItem_tax_rate_id_fkey" FOREIGN KEY (tax_rate_id) REFERENCES public."TaxRate"(id);


--
-- Name: RolePermission RolePermission_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_permission_id_fkey" FOREIGN KEY (permission_id) REFERENCES public."Permission"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RolePermission RolePermission_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_role_id_fkey" FOREIGN KEY (role_id) REFERENCES public."Role"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Student Student_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Student"
    ADD CONSTRAINT "Student_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Student Student_image_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Student"
    ADD CONSTRAINT "Student_image_id_fkey" FOREIGN KEY (image_id) REFERENCES public."Image"(id) ON DELETE SET NULL;


--
-- Name: Student Student_price_list_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Student"
    ADD CONSTRAINT "Student_price_list_id_fkey" FOREIGN KEY (price_list_id) REFERENCES public."PriceList"(id) ON DELETE SET NULL;


--
-- Name: TestPlanner TestPlanner_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TestPlanner"
    ADD CONSTRAINT "TestPlanner_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TestPlanner TestPlanner_test_center_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TestPlanner"
    ADD CONSTRAINT "TestPlanner_test_center_id_fkey" FOREIGN KEY (test_center_id) REFERENCES public."Tuv"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Theme Theme_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Theme"
    ADD CONSTRAINT "Theme_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Ticket Ticket_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Ticket"
    ADD CONSTRAINT "Ticket_order_id_fkey" FOREIGN KEY (order_id) REFERENCES public."Order"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Ticket Ticket_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Ticket"
    ADD CONSTRAINT "Ticket_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingAppointment TrainingAppointment_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingAppointment TrainingAppointment_instructor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY (instructor_id) REFERENCES public."DrivingInstructor"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TrainingAppointment TrainingAppointment_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingAppointment TrainingAppointment_test_info_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_test_info_id_fkey" FOREIGN KEY (test_info_id) REFERENCES public."TestPlanner"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TrainingAppointment TrainingAppointment_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingAppointment"
    ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY (vehicle_id) REFERENCES public."Vehicle"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TrainingHours TrainingHours_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingHours"
    ADD CONSTRAINT "TrainingHours_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingPayment TrainingPayment_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingPayment"
    ADD CONSTRAINT "TrainingPayment_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TrainingPayment TrainingPayment_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingPayment"
    ADD CONSTRAINT "TrainingPayment_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingPayment TrainingPayment_training_appointment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingPayment"
    ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY (training_appointment_id) REFERENCES public."TrainingAppointment"(id) ON DELETE SET NULL;


--
-- Name: TrainingProgress TrainingProgress_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingProgress"
    ADD CONSTRAINT "TrainingProgress_class_id_fkey" FOREIGN KEY (class_id) REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TrainingProgress TrainingProgress_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TrainingProgress"
    ADD CONSTRAINT "TrainingProgress_student_id_fkey" FOREIGN KEY (student_id) REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: UserRole UserRole_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_role_id_fkey" FOREIGN KEY (role_id) REFERENCES public."Role"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: UserRole UserRole_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: _BenefactorToStudent _BenefactorToStudent_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_BenefactorToStudent"
    ADD CONSTRAINT "_BenefactorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES public."Benefactor"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _BenefactorToStudent _BenefactorToStudent_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_BenefactorToStudent"
    ADD CONSTRAINT "_BenefactorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToDrivingInstructor _ClassToDrivingInstructor_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToDrivingInstructor"
    ADD CONSTRAINT "_ClassToDrivingInstructor_A_fkey" FOREIGN KEY ("A") REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToDrivingInstructor _ClassToDrivingInstructor_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToDrivingInstructor"
    ADD CONSTRAINT "_ClassToDrivingInstructor_B_fkey" FOREIGN KEY ("B") REFERENCES public."DrivingInstructor"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToStudent _ClassToStudent_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToStudent"
    ADD CONSTRAINT "_ClassToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToStudent _ClassToStudent_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToStudent"
    ADD CONSTRAINT "_ClassToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToTrainingCourse _ClassToTrainingCourse_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToTrainingCourse"
    ADD CONSTRAINT "_ClassToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToTrainingCourse _ClassToTrainingCourse_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToTrainingCourse"
    ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES public."TrainingCourse"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToVehicle _ClassToVehicle_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToVehicle"
    ADD CONSTRAINT "_ClassToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES public."Class"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ClassToVehicle _ClassToVehicle_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ClassToVehicle"
    ADD CONSTRAINT "_ClassToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES public."Vehicle"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _DrivingInstructorToStudent _DrivingInstructorToStudent_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToStudent"
    ADD CONSTRAINT "_DrivingInstructorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES public."DrivingInstructor"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _DrivingInstructorToStudent _DrivingInstructorToStudent_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToStudent"
    ADD CONSTRAINT "_DrivingInstructorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _DrivingInstructorToVehicle _DrivingInstructorToVehicle_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToVehicle"
    ADD CONSTRAINT "_DrivingInstructorToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES public."DrivingInstructor"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _DrivingInstructorToVehicle _DrivingInstructorToVehicle_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_DrivingInstructorToVehicle"
    ADD CONSTRAINT "_DrivingInstructorToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES public."Vehicle"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ImageToUser _ImageToUser_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ImageToUser"
    ADD CONSTRAINT "_ImageToUser_A_fkey" FOREIGN KEY ("A") REFERENCES public."Image"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _ImageToUser _ImageToUser_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_ImageToUser"
    ADD CONSTRAINT "_ImageToUser_B_fkey" FOREIGN KEY ("B") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _InvoiceToOrder _InvoiceToOrder_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_InvoiceToOrder"
    ADD CONSTRAINT "_InvoiceToOrder_A_fkey" FOREIGN KEY ("A") REFERENCES public."Invoice"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _InvoiceToOrder _InvoiceToOrder_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_InvoiceToOrder"
    ADD CONSTRAINT "_InvoiceToOrder_B_fkey" FOREIGN KEY ("B") REFERENCES public."Order"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentPaymentMethodToTrainingPayment _StudentPaymentMethodToTrainingPayment_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentPaymentMethodToTrainingPayment"
    ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_A_fkey" FOREIGN KEY ("A") REFERENCES public."StudentPaymentMethod"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentPaymentMethodToTrainingPayment _StudentPaymentMethodToTrainingPayment_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentPaymentMethodToTrainingPayment"
    ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_B_fkey" FOREIGN KEY ("B") REFERENCES public."TrainingPayment"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToStudentPaymentMethod _StudentToStudentPaymentMethod_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToStudentPaymentMethod"
    ADD CONSTRAINT "_StudentToStudentPaymentMethod_A_fkey" FOREIGN KEY ("A") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToStudentPaymentMethod _StudentToStudentPaymentMethod_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToStudentPaymentMethod"
    ADD CONSTRAINT "_StudentToStudentPaymentMethod_B_fkey" FOREIGN KEY ("B") REFERENCES public."StudentPaymentMethod"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTestPlanner _StudentToTestPlanner_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTestPlanner"
    ADD CONSTRAINT "_StudentToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTestPlanner _StudentToTestPlanner_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTestPlanner"
    ADD CONSTRAINT "_StudentToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES public."TestPlanner"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTrainingCourse _StudentToTrainingCourse_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTrainingCourse"
    ADD CONSTRAINT "_StudentToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTrainingCourse _StudentToTrainingCourse_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTrainingCourse"
    ADD CONSTRAINT "_StudentToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES public."TrainingCourse"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTuv _StudentToTuv_A_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTuv"
    ADD CONSTRAINT "_StudentToTuv_A_fkey" FOREIGN KEY ("A") REFERENCES public."Student"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: _StudentToTuv _StudentToTuv_B_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."_StudentToTuv"
    ADD CONSTRAINT "_StudentToTuv_B_fkey" FOREIGN KEY ("B") REFERENCES public."Tuv"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

