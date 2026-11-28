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

const source = (document, page, paragraph, clause) => ({ document, page, paragraph, clause });
export const FIELDS = [
  { id: 'borrower', label: 'Borrower legal name', group: 'Parties', type: 'text', initial: 'Northstar Renewables (Pty) Ltd', sources: [source('agreement', 1, 'parties', 'Parties'), source('certificate', 1, 'company', '1. Registered entity')] },
  { id: 'registration', label: 'Registration number', group: 'Parties', type: 'text', initial: '2019/284731/07', sources: [source('certificate', 1, 'company', '1. Registered entity')] },
  { id: 'lender', label: 'Lender', group: 'Parties', type: 'text', initial: 'Aurora Bank Limited', sources: [source('agreement', 1, 'parties', 'Parties')] },
  { id: 'amount', label: 'Facility amount', group: 'Facility', type: 'money', initial: '250000000', issue: 'conflict', sources: [source('agreement', 1, 'amount', '2.2 Total commitments'), source('amendment', 1, 'amendamount', '2. Amendment of commitments')], amendment: '300000000' },
  { id: 'currency', label: 'Currency', group: 'Facility', type: 'currency', initial: 'ZAR', sources: [source('agreement', 1, 'type', '2.1 The facility')] },
  { id: 'facilityType', label: 'Facility type', group: 'Facility', type: 'text', initial: 'Senior secured term loan', sources: [source('agreement', 1, 'type', '2.1 The facility')] },
  { id: 'margin', label: 'Interest margin', group: 'Pricing', type: 'percent', initial: '2.75', issue: 'check', sources: [source('agreement', 2, 'pricing', '8.1 Calculation of interest')], suffix: '% p.a.' },
  { id: 'benchmark', label: 'Reference rate', group: 'Pricing', type: 'text', initial: '3-month JIBAR', sources: [source('agreement', 2, 'pricing', '8.1 Calculation of interest')] },
  { id: 'frequency', label: 'Payment frequency', group: 'Pricing', type: 'frequency', initial: '', issue: 'missing', sources: [source('schedule', 1, 'frequency', '1. Payment frequency')] },
  { id: 'signingDate', label: 'Agreement date', group: 'Dates', type: 'date', initial: '2026-06-12', sources: [source('agreement', 1, 'parties', 'Parties')] },
  { id: 'effectiveDate', label: 'Amendment effective date', group: 'Dates', type: 'date', initial: '2026-07-01', sources: [source('amendment', 1, 'effective', '3. Effective date')] },
  { id: 'maturity', label: 'Maturity date', group: 'Dates', type: 'date', initial: '2031-06-30', sources: [source('agreement', 2, 'maturity', '9.1 Final repayment')] },
];

export function formatValue(field, value) {
  if (!value) return 'Not extracted';
  if (field.type === 'money') return `R ${Number(value).toLocaleString('en-ZA')}`;
  if (field.type === 'percent') return `${value}% p.a.`;
  if (field.type === 'date') return new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return value;
}
