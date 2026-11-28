export const DEAL = {
  id: 'AUR-2026-0142', name: 'Northstar Renewables', subtitle: 'Senior secured term facility',
  borrower: 'Northstar Renewables (Pty) Ltd', reviewer: 'Alex Morgan', role: 'Deal manager',
};

export const DOCUMENTS = [
  { id: 'agreement', title: 'Facility Agreement', short: 'Facility agreement', date: '12 Jun 2026', pages: [
    { number: 1, heading: 'PARTIES & FACILITY', section: '1. Definitions and interpretation', paragraphs: [
      { id: 'parties', label: 'Parties', text: 'This Facility Agreement is made on 12 June 2026 between Northstar Renewables (Pty) Ltd, a private company registered in South Africa under registration number 2019/284731/07 (the Borrower), and Aurora Bank Limited (the Lender).' },
      { id: 'type', label: '2.1 The facility', text: 'Subject to the terms of this Agreement, the Lender makes available to the Borrower a senior secured term loan facility denominated in South African Rand (ZAR).' },
      { id: 'amount', label: '2.2 Total commitments', text: 'The aggregate principal amount of the Facility shall not exceed ZAR 250,000,000 (two hundred and fifty million rand).' },
    ] },
    { number: 2, heading: 'INTEREST & REPAYMENT', section: '8. Interest and repayment', paragraphs: [
      { id: 'pricing', label: '8.1 Calculation of interest', text: 'The rate of interest for each Interest Period is the aggregate of three-month JIBAR and the Margin. The Margin is 2.50 per cent per annum.' },
      { id: 'maturity', label: '9.1 Final repayment', text: 'The Borrower shall repay all outstanding amounts under the Facility on the Final Maturity Date, being 30 June 2031.' },
      { id: 'schedule', label: '9.2 Payment schedule', text: 'Interest shall be payable at the intervals set out in the agreed Payment Schedule, which forms part of this Agreement.' },
    ] },
  ] },
  { id: 'amendment', title: 'Amendment No. 1', short: 'Amendment no. 1', date: '25 Jun 2026', pages: [
    { number: 1, heading: 'AMENDMENT NO. 1', section: 'Amendment to the Facility Agreement', paragraphs: [
      { id: 'amendparties', label: '1. Parties and background', text: 'Northstar Renewables (Pty) Ltd and Aurora Bank Limited agree to amend the Facility Agreement dated 12 June 2026 on the terms set out below.' },
      { id: 'amendamount', label: '2. Amendment of commitments', text: 'With effect from the Effective Date, clause 2.2 of the Facility Agreement is replaced in its entirety. The aggregate principal amount of the Facility shall not exceed ZAR 300,000,000 (three hundred million rand).' },
      { id: 'effective', label: '3. Effective date and continuing terms', text: 'The Effective Date of this Amendment is 1 July 2026. From that date, clause 2 above supersedes clause 2.2 of the Facility Agreement. All other terms remain in full force and effect.' },
    ] },
  ] },
  { id: 'schedule', title: 'Payment Schedule', short: 'Payment schedule', date: '12 Jun 2026', pages: [
    { number: 1, heading: 'PAYMENT SCHEDULE', section: 'Schedule 3 · Interest payment dates', paragraphs: [
      { id: 'scheduleparties', label: 'Related facility', text: 'This schedule relates to the ZAR senior secured term facility between Northstar Renewables (Pty) Ltd and Aurora Bank Limited dated 12 June 2026.' },
      { id: 'frequency', label: '1. Payment frequency', text: 'Interest payment frequency: Quarterly. Interest is payable on 31 March, 30 June, 30 September and 31 December in each calendar year, subject to the Johannesburg business day convention.' },
      { id: 'firstpayment', label: '2. First interest payment', text: 'The first interest payment date is 30 September 2026. The final payment shall fall on the Final Maturity Date.' },
    ] },
  ] },
  { id: 'certificate', title: 'Company Certificate', short: 'Company certificate', date: '10 Jun 2026', pages: [
    { number: 1, heading: 'COMPANY CERTIFICATE', section: 'Corporate particulars', paragraphs: [
      { id: 'company', label: '1. Registered entity', text: 'Legal name: Northstar Renewables (Pty) Ltd. CIPC registration number: 2019/284731/07. Registered office: Sandton, Johannesburg, South Africa.' },
      { id: 'authority', label: '2. Authority', text: 'The company confirms that its authorised signatories have authority to enter into the Facility Agreement with Aurora Bank Limited.' },
    ] },
  ] },
];

export const FREQUENCIES = ['Monthly', 'Quarterly', 'Semi-annually', 'Annually'];

const source = (document, page, paragraph, clause) => ({ document, page, paragraph, clause });

const SOURCES = {
  parties: source('agreement', 1, 'parties', 'Parties'),
  facility: source('agreement', 1, 'type', '2.1 The facility'),
  commitments: source('agreement', 1, 'amount', '2.2 Total commitments'),
  pricing: source('agreement', 2, 'pricing', '8.1 Calculation of interest'),
  maturity: source('agreement', 2, 'maturity', '9.1 Final repayment'),
  amendedCommitments: source('amendment', 1, 'amendamount', '2. Amendment of commitments'),
  effectiveDate: source('amendment', 1, 'effective', '3. Effective date'),
  frequency: source('schedule', 1, 'frequency', '1. Payment frequency'),
  company: source('certificate', 1, 'company', '1. Registered entity'),
};

// One entry per extracted term. `initial` is what the AI returned ('' = not found),
// `issue` is why it was flagged, `options` lists the competing values for a conflict,
// and `after` / `notBefore` order a date against another field.
export const FIELDS = [
  {
    id: 'borrower', label: 'Borrower legal name', type: 'text',
    initial: 'Northstar Renewables (Pty) Ltd',
    sources: [SOURCES.parties, SOURCES.company],
  },
  {
    id: 'registration', label: 'Registration number', type: 'text',
    initial: '2019/284731/07',
    sources: [SOURCES.company],
  },
  {
    id: 'lender', label: 'Lender', type: 'text',
    initial: 'Aurora Bank Limited',
    sources: [SOURCES.parties],
  },
  {
    id: 'amount', label: 'Facility amount', type: 'money',
    initial: '250000000',
    issue: 'conflict',
    sources: [SOURCES.commitments, SOURCES.amendedCommitments],
    options: [
      { key: 'original', value: '250000000', sourceIndex: 0, context: 'signed 12 Jun 2026' },
      { key: 'amended', value: '300000000', sourceIndex: 1, context: 'effective 1 Jul 2026' },
    ],
  },
  {
    id: 'currency', label: 'Currency', type: 'currency',
    initial: 'ZAR',
    sources: [SOURCES.facility],
  },
  {
    id: 'facilityType', label: 'Facility type', type: 'text',
    initial: 'Senior secured term loan',
    sources: [SOURCES.facility],
  },
  {
    id: 'margin', label: 'Interest margin', type: 'percent',
    initial: '2.75',
    issue: 'check',
    sources: [SOURCES.pricing],
  },
  {
    id: 'benchmark', label: 'Reference rate', type: 'text',
    initial: '3-month JIBAR',
    sources: [SOURCES.pricing],
  },
  {
    id: 'frequency', label: 'Payment frequency', type: 'frequency',
    initial: '',
    issue: 'missing',
    sources: [SOURCES.frequency],
  },
  {
    id: 'signingDate', label: 'Agreement date', type: 'date',
    initial: '2026-06-12',
    sources: [SOURCES.parties],
  },
  {
    id: 'effectiveDate', label: 'Amendment effective date', type: 'date',
    initial: '2026-07-01',
    sources: [SOURCES.effectiveDate],
    notBefore: 'signingDate',
  },
  {
    id: 'maturity', label: 'Maturity date', type: 'date',
    initial: '2031-06-30',
    sources: [SOURCES.maturity],
    after: 'signingDate',
  },
];
