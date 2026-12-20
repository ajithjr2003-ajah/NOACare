export const LEGAL_EFFECTIVE_DATE = '2026-12-20';
export const SUPPORT_CONTACT_EMAIL = 'noacareissue@gmail.com';
export const CDSS_STATEMENT =
  'This is a clinical decision support tool, not a prescribing order or clinical approval.';

export const LEGAL_DOCUMENTS = Object.freeze({
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      'Describes how NOACare collects, processes, protects, and stores account and clinical decision-support information.',
    sections: [
      {
        heading: '1. Introduction and Scope',
        paragraphs: [
          'This Privacy Policy applies to the NOACare clinical decision support web application and its authenticated account, assessment, and feedback workflows. It reflects only the data practices currently implemented in the application and is provided for legal and clinical review prior to full publication.',
        ],
      },
      {
        heading: '2. Information Collected',
        paragraphs: [
          'NOACare collects information that you directly provide when registering, managing your account, creating assessments, or submitting support feedback, as well as technical request metadata required to maintain authenticated sessions and protect API endpoints.',
        ],
      },
      {
        heading: '3. Professional Account Information',
        paragraphs: [
          'The browser stores navigation preferences and record identifiers for resuming saved work in this tab. Sign out before leaving a shared device. Account records include your full name, professional email address, username, professional role, registration number, institution or organization, country, account status, password hash (never plaintext), session token version, and saved UI/unit preferences (weight, height and serum creatinine units).',
        ],
      },
      {
        heading: '4. Clinical Information Processing',
        paragraphs: [
          'Authorized users may enter patient assessment data (such as age, sex, measurements, laboratory values, clinical history, and medication details) strictly for owner-scoped clinical decision support. During pre-authorization evaluation, only synthetic or authorized non-production records should be entered. Existing saved measurements retain their original stored units and values when user preferences change.',
        ],
      },
      {
        heading: '5. Purposes of Data Processing',
        paragraphs: [
          'Information is processed solely to authenticate authorized users, enforce account and session security, persist user-selected unit preferences, generate deterministic clinical decision-support outputs, maintain owner-scoped assessment records, and process user-initiated support feedback.',
        ],
      },
      {
        heading: '6. Authentication and Session Security',
        paragraphs: [
          'Passwords are hashed with bcrypt prior to storage. Authenticated sessions use signed HTTP-only cookies paired with CSRF protection tokens and server-side token version checks. Changing a password or signing out from all devices increments the account token version to revoke prior active sessions. Registration and email changes use a time-limited email code. Email ownership alone does not verify professional qualifications. Password reset tokens are stored as cryptographic hashes and are single-use and time-limited.',
        ],
      },
      {
        heading: '7. Database and Hosting Service Usage',
        paragraphs: [
          'NOACare uses third-party infrastructure to operate: a hosted frontend platform (Vercel), a hosted backend API service (Render), and a managed PostgreSQL database (Neon). Access to backend and database services is controlled through server-side environment configuration.',
        ],
      },
      {
        heading: '8. Feedback and Support Communications',
        paragraphs: [
          `When you submit the Feedback & Support form, your category, subject, description, optional reply email, and application version/build metadata are transmitted via the server-configured authenticated email provider to ${SUPPORT_CONTACT_EMAIL}. Patient identifiers, clinical records, credentials, and authentication tokens are never automatically attached, and automated screening blocks common sensitive patterns before sending. Audit records of delivery attempts are stored without raw passwords or tokens.`,
        ],
      },
      {
        heading: '9. Data Sharing and Service Providers',
        paragraphs: [
          'NOACare does not sell personal information. Data is processed only by the hosting, database, and email delivery providers configured by the application operator (Vercel, Render, Neon PostgreSQL, and Brevo or the configured transactional email service) as needed to deliver the requested functionality.',
        ],
      },
      {
        heading: '10. Data Retention and Deletion',
        paragraphs: [
          `Specific statutory or institutional retention schedules have not been independently finalized within this application. Account and assessment records remain in the configured database until removed by an authorized operator or through a verified deletion request sent to ${SUPPORT_CONTACT_EMAIL}.`,
        ],
      },
      {
        heading: '11. User Privacy Requests',
        paragraphs: [
          `You may review and update core professional account details in Settings → My Profile. To request access, correction of restricted fields, or deletion of your account data, contact ${SUPPORT_CONTACT_EMAIL} from your registered professional email address.`,
        ],
      },
      {
        heading: '12. Contact Information',
        paragraphs: [
          `Privacy and support inquiries: ${SUPPORT_CONTACT_EMAIL}.`,
        ],
      },
      {
        heading: '13. Effective Date and Revision History',
        paragraphs: [
          `Effective date: ${LEGAL_EFFECTIVE_DATE}. Revision 1.0 — Structured policy aligned with implemented Settings, Neon PostgreSQL persistence, session security, and server-side feedback delivery. Subject to owner, legal, and clinical governance review.`,
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Terms and Conditions',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      'Governs authorized access, account responsibilities, permitted use, and operational limitations of NOACare.',
    sections: [
      {
        heading: '1. Acceptance of Terms',
        paragraphs: [
          'By accessing or using NOACare, you agree to comply with these Terms and Conditions and any applicable institutional, clinical, and regulatory requirements. These terms are provided for owner and legal review prior to binding publication.',
        ],
      },
      {
        heading: '2. Eligibility and Intended Users',
        paragraphs: [
          'NOACare is intended exclusively for qualified healthcare professionals, authorized clinical staff, and supervised healthcare trainees evaluating anticoagulation decision-support workflows.',
        ],
      },
      {
        heading: '3. Account Responsibilities',
        paragraphs: [
          'You are responsible for providing accurate professional details, keeping your password confidential, confirming sensitive profile changes with your current password, and signing out on shared devices. Changes to professional role, registration details, or email address may require verification workflows before activation.',
        ],
      },
      {
        heading: '4. Authorized and Prohibited Use',
        paragraphs: [
          'You may use NOACare only for lawful clinical decision-support evaluation and authorized workflows. You must not attempt to bypass authentication or CSRF controls, escalate administrative privileges, alter verification or clinical authorization statuses, fabricate patient data, enter unauthorized real patient identifiers into evaluation environments, or submit credentials/tokens in feedback forms.',
        ],
      },
      {
        heading: '5. Clinical Decision Support Limitations',
        paragraphs: [
          CDSS_STATEMENT,
          'Outputs depend on the completeness and accuracy of entered data, applicable clinical evidence, and regional prescribing context. Final prescribing, dosing, switching, and monitoring decisions remain solely with the responsible qualified clinician.',
        ],
      },
      {
        heading: '6. Accuracy and Availability Limitations',
        paragraphs: [
          'NOACare is provided on an as-available basis. While deterministic rules and automated verification checks are applied, the application does not warrant uninterrupted availability, error-free operation, or suitability for every clinical scenario.',
        ],
      },
      {
        heading: '7. Intellectual Property',
        paragraphs: [
          'Application code, interface design, rule structures, and documentation are managed by the NOACare project maintainers and remain subject to formal ownership and licensing review by the project owner. Referenced third-party drug labels and clinical guidelines remain the property of their respective publishers.',
        ],
      },
      {
        heading: '8. Account Suspension and Termination',
        paragraphs: [
          'The operator may suspend or revoke access for accounts that violate these terms, fail verification checks, present security risks, or are no longer authorized for the workspace.',
        ],
      },
      {
        heading: '9. Changes to the Service and Terms',
        paragraphs: [
          'Features, clinical evidence versions, and these terms may be updated as the application evolves. Continued use after updates are published constitutes acceptance of the revised terms.',
        ],
      },
      {
        heading: '10. Support Contact',
        paragraphs: [
          `For questions regarding these terms or account access, contact ${SUPPORT_CONTACT_EMAIL}.`,
        ],
      },
    ],
  },
  disclaimer: {
    id: 'disclaimer',
    title: 'Clinical Disclaimer',
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    summary:
      'Clarifies the role, scope, and clinical verification obligations for NOACare decision-support outputs.',
    sections: [
      {
        heading: 'Clinical Decision Support Notice',
        paragraphs: [
          CDSS_STATEMENT,
          'NOACare does not independently prescribe medication and does not replace professional clinical judgment, institutional protocols, or pharmacist/physician verification.',
        ],
      },
      {
        heading: 'Dependence on Input Quality and Context',
        paragraphs: [
          'Recommendations depend directly on the accuracy, completeness, and timeliness of entered patient information (including weight, height, serum creatinine, age, indication, hepatic/renal status, bleeding risk, and concomitant medications), as well as the applicable evidence version and individual clinical circumstances.',
        ],
      },
      {
        heading: 'Verification Responsibility',
        paragraphs: [
          'Qualified healthcare professionals must independently verify all patient-specific recommendations against current approved prescribing information, local regulatory labeling (including Indian product inserts where applicable), renal/hepatic function calculations, drug-drug interactions, and patient preferences prior to any clinical action.',
        ],
      },
      {
        heading: 'Unsupported or Incomplete Information',
        paragraphs: [
          'Unsupported indications, rare drug combinations, extreme physiological values, missing laboratory results, or incomplete clinical history may require specialist consultation or manual clinical review outside NOACare.',
        ],
      },
      {
        heading: 'Release and Authorized-Use Restrictions',
        paragraphs: [
          'Actual clinical release and authorized-use restrictions remain applicable. Nothing in this application, its settings, or its outputs implies regulatory approval or independent clinical authorization.',
        ],
      },
      {
        heading: 'Support Contact',
        paragraphs: [
          `To report a technical discrepancy or clinical workflow concern (without patient identifiers), email ${SUPPORT_CONTACT_EMAIL} or use Settings → Feedback & Support.`,
        ],
      },
    ],
  },
});

export const LEGAL_DOCUMENT_ORDER = Object.freeze(['privacy', 'terms', 'disclaimer']);
