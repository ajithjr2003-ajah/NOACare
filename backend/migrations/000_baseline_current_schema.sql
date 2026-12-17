--
-- PostgreSQL database dump
--

\restrict TS2OzqUb6o4maClIKRmQXdsXyrdPZ3Awvj3kdJBHsGQ2zRnNay6PIBL79rVL82n

-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: account_verification_audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_verification_audit (
    id bigint NOT NULL,
    account_id bigint NOT NULL,
    administrator_id bigint NOT NULL,
    decision character varying(10) NOT NULL,
    reason character varying(1000) NOT NULL,
    previous_status character varying(20) NOT NULL,
    new_status character varying(20) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT account_verification_audit_decision_check CHECK (((decision)::text = ANY ((ARRAY['approve'::character varying, 'reject'::character varying])::text[]))),
    CONSTRAINT account_verification_audit_new_status_check CHECK (((new_status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying])::text[]))),
    CONSTRAINT account_verification_audit_previous_status_check CHECK (((previous_status)::text = 'pending'::text)),
    CONSTRAINT account_verification_audit_reason_check CHECK (((char_length(btrim((reason)::text)) >= 10) AND (char_length(btrim((reason)::text)) <= 1000)))
);


--
-- Name: account_verification_audit_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.account_verification_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: account_verification_audit_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.account_verification_audit_id_seq OWNED BY public.account_verification_audit.id;


--
-- Name: assessment_amendments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessment_amendments (
    id bigint NOT NULL,
    patient_id bigint NOT NULL,
    source_assessment_id bigint NOT NULL,
    professional_id bigint NOT NULL,
    reason character varying(500) NOT NULL,
    correction_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: assessment_amendments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.assessment_amendments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: assessment_amendments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.assessment_amendments_id_seq OWNED BY public.assessment_amendments.id;


--
-- Name: assessments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessments (
    id bigint NOT NULL,
    patient_id bigint NOT NULL,
    professional_id bigint NOT NULL,
    status character varying(20) DEFAULT 'draft'::character varying NOT NULL,
    current_step smallint DEFAULT 1 NOT NULL,
    patient_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    clinical_info jsonb DEFAULT '{}'::jsonb NOT NULL,
    laboratory_vitals jsonb DEFAULT '{}'::jsonb NOT NULL,
    medication_details jsonb DEFAULT '{}'::jsonb NOT NULL,
    assessment_results jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    completed_at timestamp with time zone,
    version integer DEFAULT 1 NOT NULL,
    CONSTRAINT chk_assessment_status CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('completed'::character varying)::text, ('archived'::character varying)::text]))),
    CONSTRAINT chk_assessment_step CHECK (((current_step >= 1) AND (current_step <= 5)))
);


--
-- Name: assessments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.assessments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.assessments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: healthcare_professionals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.healthcare_professionals (
    id bigint NOT NULL,
    full_name character varying(150) NOT NULL,
    professional_email character varying(255) NOT NULL,
    username character varying(50) NOT NULL,
    password_hash text NOT NULL,
    professional_role character varying(50) NOT NULL,
    hospital_or_organization character varying(200) NOT NULL,
    registration_number character varying(100) NOT NULL,
    country character varying(100) DEFAULT 'India'::character varying NOT NULL,
    terms_accepted boolean DEFAULT false NOT NULL,
    privacy_accepted boolean DEFAULT false NOT NULL,
    professional_declaration boolean DEFAULT false NOT NULL,
    account_status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    CONSTRAINT valid_account_status CHECK (((account_status)::text = ANY (ARRAY[('pending'::character varying)::text, ('active'::character varying)::text, ('suspended'::character varying)::text]))),
    CONSTRAINT valid_role CHECK (((professional_role)::text = ANY (ARRAY[('doctor'::character varying)::text, ('pharmacist'::character varying)::text, ('independent_pharmacist'::character varying)::text, ('clinical_pharmacist'::character varying)::text, ('healthcare_trainee'::character varying)::text, ('other_healthcare_professional'::character varying)::text])))
);


--
-- Name: healthcare_professionals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.healthcare_professionals_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: healthcare_professionals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.healthcare_professionals_id_seq OWNED BY public.healthcare_professionals.id;


--
-- Name: patients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.patients (
    id bigint NOT NULL,
    professional_id bigint NOT NULL,
    patient_code character varying(30) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at timestamp with time zone
);


--
-- Name: patients_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.patients ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.patients_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    full_name character varying(150) NOT NULL,
    email character varying(255) NOT NULL,
    username character varying(50) NOT NULL,
    password_hash text NOT NULL,
    profession character varying(50) NOT NULL,
    registration_number character varying(100),
    institution character varying(200),
    country character varying(100) DEFAULT 'India'::character varying,
    verification_status character varying(20) DEFAULT 'pending'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_profession_check CHECK (((profession)::text = ANY (ARRAY[('Doctor'::character varying)::text, ('Pharmacist'::character varying)::text, ('Authorized Healthcare Trainee'::character varying)::text]))),
    CONSTRAINT users_verification_status_check CHECK (((verification_status)::text = ANY (ARRAY[('pending'::character varying)::text, ('verified'::character varying)::text, ('rejected'::character varying)::text])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: account_verification_audit id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_verification_audit ALTER COLUMN id SET DEFAULT nextval('public.account_verification_audit_id_seq'::regclass);


--
-- Name: assessment_amendments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments ALTER COLUMN id SET DEFAULT nextval('public.assessment_amendments_id_seq'::regclass);


--
-- Name: healthcare_professionals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.healthcare_professionals ALTER COLUMN id SET DEFAULT nextval('public.healthcare_professionals_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: account_verification_audit account_verification_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_verification_audit
    ADD CONSTRAINT account_verification_audit_pkey PRIMARY KEY (id);


--
-- Name: assessment_amendments assessment_amendments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT assessment_amendments_pkey PRIMARY KEY (id);


--
-- Name: assessments assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_pkey PRIMARY KEY (id);


--
-- Name: healthcare_professionals healthcare_professionals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.healthcare_professionals
    ADD CONSTRAINT healthcare_professionals_pkey PRIMARY KEY (id);


--
-- Name: healthcare_professionals healthcare_professionals_professional_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.healthcare_professionals
    ADD CONSTRAINT healthcare_professionals_professional_email_key UNIQUE (professional_email);


--
-- Name: healthcare_professionals healthcare_professionals_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.healthcare_professionals
    ADD CONSTRAINT healthcare_professionals_username_key UNIQUE (username);


--
-- Name: patients patients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT patients_pkey PRIMARY KEY (id);


--
-- Name: assessments uq_assessments_id_patient_professional; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT uq_assessments_id_patient_professional UNIQUE (id, patient_id, professional_id);


--
-- Name: patients uq_patient_id_professional; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT uq_patient_id_professional UNIQUE (id, professional_id);


--
-- Name: patients uq_patient_professional_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT uq_patient_professional_code UNIQUE (professional_id, patient_code);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: idx_account_verification_audit_account_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_account_verification_audit_account_created ON public.account_verification_audit USING btree (account_id, created_at DESC);


--
-- Name: idx_account_verification_audit_admin_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_account_verification_audit_admin_created ON public.account_verification_audit USING btree (administrator_id, created_at DESC);


--
-- Name: idx_assessment_amendments_patient_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessment_amendments_patient_created ON public.assessment_amendments USING btree (patient_id, created_at DESC);


--
-- Name: idx_assessment_amendments_professional; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessment_amendments_professional ON public.assessment_amendments USING btree (professional_id);


--
-- Name: idx_assessments_patient; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_patient ON public.assessments USING btree (patient_id);


--
-- Name: idx_assessments_professional; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_professional ON public.assessments USING btree (professional_id);


--
-- Name: idx_assessments_updated; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_updated ON public.assessments USING btree (updated_at DESC);


--
-- Name: idx_patients_professional; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_patients_professional ON public.patients USING btree (professional_id);


--
-- Name: unique_healthcare_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX unique_healthcare_email ON public.healthcare_professionals USING btree (lower((professional_email)::text));


--
-- Name: unique_healthcare_username; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX unique_healthcare_username ON public.healthcare_professionals USING btree (lower((username)::text));


--
-- Name: assessment_amendments assessment_amendments_patient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT assessment_amendments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE RESTRICT;


--
-- Name: assessment_amendments assessment_amendments_professional_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT assessment_amendments_professional_id_fkey FOREIGN KEY (professional_id) REFERENCES public.healthcare_professionals(id) ON DELETE RESTRICT;


--
-- Name: assessment_amendments assessment_amendments_source_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT assessment_amendments_source_assessment_id_fkey FOREIGN KEY (source_assessment_id) REFERENCES public.assessments(id) ON DELETE RESTRICT;


--
-- Name: assessment_amendments fk_amendment_patient_professional_owner; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT fk_amendment_patient_professional_owner FOREIGN KEY (patient_id, professional_id) REFERENCES public.patients(id, professional_id) ON DELETE RESTRICT;


--
-- Name: assessment_amendments fk_amendment_source_assessment_owner; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessment_amendments
    ADD CONSTRAINT fk_amendment_source_assessment_owner FOREIGN KEY (source_assessment_id, patient_id, professional_id) REFERENCES public.assessments(id, patient_id, professional_id) ON DELETE RESTRICT;


--
-- Name: assessments fk_assessment_patient_owner; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT fk_assessment_patient_owner FOREIGN KEY (patient_id, professional_id) REFERENCES public.patients(id, professional_id);


--
-- Name: assessments fk_assessment_professional; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT fk_assessment_professional FOREIGN KEY (professional_id) REFERENCES public.healthcare_professionals(id);


--
-- Name: patients fk_patients_professional; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patients
    ADD CONSTRAINT fk_patients_professional FOREIGN KEY (professional_id) REFERENCES public.healthcare_professionals(id);


--
-- PostgreSQL database dump complete
--

\unrestrict TS2OzqUb6o4maClIKRmQXdsXyrdPZ3Awvj3kdJBHsGQ2zRnNay6PIBL79rVL82n

