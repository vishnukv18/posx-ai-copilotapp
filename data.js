// Sample content, based on the Figma file "Posibolt Mobile App".
// Every figure is built from the "today, all locations" values below: app.js scales
// them by day and splits them by location, so totals, lists and charts always agree.
const PERIODS = ['Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'Current Month', 'Previous Month', 'Custom'];

// Sales by location; these add up to the $81,733 total.
const STORES = [['West Mall', 'Calicut', 22480, 'Metro'], ['Besto Calicut', 'Kannur', 18950], ['Sunrise Plaza', 'Bangalore', 16740], ['Oceanic Center', 'Kochi', 12305], ['Greenfield Mart', 'Kochi', 11258]];
const TOTAL_SALES = STORES.reduce((t, s) => t + s[2], 0);
// Counts: [all locations, West Mall]. The other locations share the rest by sales.
const UNITS = [1240, 312], TRANSACTIONS = [387, 106], CUSTOMERS = [370, 102];
// Hourly sales from 9 AM: Sales + Laybuy add up to the total, with the peak at 2-3 PM.
const HOURLY = [
  [1500, 2100, 3000, 4300, 7100, 10460, 5700, 3800, 5500, 6400, 4873, 2900],
  [700, 1000, 1300, 1800, 2700, 3800, 2500, 1800, 2400, 2700, 2100, 1300],
  [400, 600, 900, 1200, 1900, 2600, 1800, 1300, 1800, 2000, 1500, 1000]
];
const PEAK_HOUR = 5; // 2-3 PM
const PURCHASES = 38700, PURCHASE_RETURNS = 12000;

// [name, units, West Mall units, unit price]
const TOP5 = [['Basmati Rice 25 kg', 208, 52, 62], ['Cola, Case of 24', 175, 44, 45], ['Mango Juice, Case of 24', 200, 50, 48], ['Sunflower Oil 15 L', 180, 45, 68], ['Frozen Chicken 15 kg', 150, 38, 82]];

const REPORTS = {
  sales: {
    title: 'Sales', sub: 'View sales performance', card: 'View sales performance, revenue trends, transactions, and payments', icon: 'r-sale', tint: '#e5f5ff',
    summary: 'Sales Summary',
    metrics: [['Total Sales', TOTAL_SALES, 'money'], ['Sales Quantity', UNITS, 'count'], ['No of Transactions', TRANSACTIONS, 'count'], ['Average Basket Value', 0, 'basket']]
  },
  purchase: {
    title: 'Purchase', sub: 'View Purchase performance', card: 'Monitor purchases, suppliers, orders, returns, and invoices', icon: 'r-cart', tint: '#fef3f2',
    summary: 'Purchase Summary',
    metrics: [['Total Purchase', PURCHASES, 'money'], ['Average PO Value', '$387.00'], ['Total Payables', 860000, 'stock'], ['PO Return (Value)', PURCHASE_RETURNS, 'money']]
  },
  stock: {
    title: 'Stock', sub: 'View stock levels and value', card: 'Track inventory levels, value, movement, and low stock items', icon: 'r-container', tint: '#fafafa',
    summary: 'Stock Overview',
    metrics: [['Total Unique Products', '387'], ['Inventory Value', 27000, 'stock'], ['Average Margin %', '45%'], ['Stock Retail Value', 49000, 'stock']]
  },
  accounting: {
    title: 'Accounting', sub: 'Track finances and balances', card: 'Manage invoices, expenses, journal entries, and financial reports.', icon: 'r-calc', tint: '#f5fbee',
    summary: 'Accounting Overview',
    metrics: [['Booked Expenses', 18645.08, 'money'], ['Other Income', 2487.56, 'money'], ['Receipts', 84231.54, 'money'], ['Payments', 97248.03, 'money']]
  }
};
// [name, orders, order value, category]: 92 of the day's 100 orders and $35,710 of its $38,700.
const SUPPLIERS = [['Quillbrook Foods', 12, 4880, 'Groceries'], ['Frostwick Foods', 11, 4370, 'Frozen'], ['Urban Stitch Manufacturers', 10, 4000, 'Accessories'], ['Tamberley Foods', 10, 3690, 'Groceries'], ['Denvari Apparel', 9, 3440, 'Accessories'], ['Zestmere Beverages', 9, 3370, 'Beverages'], ['Brelinta Biscuits', 9, 3300, 'Groceries'], ['Polar Cold Chain', 8, 3120, 'Frozen'], ['Harvest Grain Traders', 8, 2990, 'Groceries'], ['BrightHome Supplies', 6, 2550, 'Cleaning']];
// [name, units sold, units left, West Mall units sold]
const STOCK10 = [['Basmati Rice 25 kg', 208, 2, 52], ['Mango Juice, Case of 24', 200, 2, 50], ['Sunflower Oil 15 L', 180, 2, 45], ['Cola, Case of 24', 175, 6, 44], ['Frozen Chicken 15 kg', 150, 8, 38], ['Instant Coffee Carton', 60, 8], ['Laundry Detergent 10 kg', 50, 8], ['Butter Cookies Carton', 45, 8], ['Frozen Fries 10 kg', 40, 8], ['Canvas Tote Bags, Pack of 10', 35, 19]];
const PAYABLES = [['Quillbrook Foods', 'VEN0001', 220000], ['Tamberley Foods', 'VEN0002', 176500], ['Urban Stitch Manufacturers', 'VEN0003', 134000], ['Denvari Apparel', 'VEN0004', 118000], ['Brelinta Biscuits', 'VEN0005', 103500]];
const RECEIVABLES = [['City Fresh Hypermarket', 'CUST0001', 245000], ['Royal Grocery Stores', 'CUST0002', 198500], ['Blue Ocean Retail', 'CUST0003', 172000], ['Horizon Superstores', 'CUST0004', 149750], ['Sunrise Wholesale Ltd.', 'CUST0005', 128300]];

// Figures behind the insights. Not in the Figma design.
// [region, its locations, sales change on last year in %]
const REGIONS = [['North', ['West Mall', 'Besto Calicut'], 5.5], ['South', ['Oceanic Center', 'Greenfield Mart'], -2.4], ['East', ['Sunrise Plaza'], 1.8]];
// Sales by category on Home: [name, share %, value in thousands, colour]
const SALES_CATEGORIES = [['Food', 50, 40.9, '#fdb022'], ['Drink', 28, 22.9, '#f97066'], ['Bakery', 10, 8.2, '#47cd89'], ['Other', 12, 9.8, '#717bbc']];
// [category, stock value, retail value]: adds up to the Stock report's $27,000 and $49,000.
const MARGINS = [['Groceries', 10800, 19640], ['Beverages', 2700, 4660], ['Accessories', 5400, 10380], ['Frozen', 5400, 9470], ['Cleaning', 2700, 4850]];
// [supplier, average delivery days now, last quarter]
const DELIVERY = [['Quillbrook Foods', 3.5, 4.5], ['Frostwick Foods', 4, 5], ['Urban Stitch Manufacturers', 4.5, 5.5], ['Tamberley Foods', 3.8, 4.6], ['Denvari Apparel', 4.2, 5.4]];

// [icon, tint, title, body, alert strip, where tapping leads: a report, or a question for Copilot]
const INSIGHTS = [
  ['alert-triangle', '#fef3f2', 'Unusual Sales Pattern', 'Sales dropped 23% yesterday compared to daily average. Possible cause: low footfall / inventory gap.', 'Immediate Action Recommended', { ask: 'Show today vs yesterday sales comparison' }],
  ['check-broken', '#ecfdf3', 'High Margin Category', 'Accessories maintain the highest GP at 48%.<br>Opportunity to push bundle promotions.', '', { report: 'stock', section: 'margin' }],
  ['sale-amber', '#fffaeb', 'Sales Performance Review', 'Sales in the North region increased by 5.5% New marketing strategies contributing to growth.', '', { report: 'sales', section: 'region' }],
  ['alert-triangle', '#fef3f2', 'Margin Drop Alert', 'Overall gross margin dropped by 3.1%.<br>High discount usage in Kochi branch identified', '', { ask: 'Which products have low margins?' }],
  ['check-broken', '#ecfdf3', 'Customer Feedback Summary', 'Customer satisfaction scores improved by 12%. Positive feedback received on new product line.', '', { ask: 'What is driving customer satisfaction?' }],
  ['check-broken', '#ecfdf3', 'Supply Chain Update', 'Delivery times improved by 20%. New logistics partnerships enhancing efficiency.', '', { report: 'purchase', section: 'delivery' }]
];
const FAQS = [
  ['What is PosX Pilot?', 'PosX Pilot is a mobile app that helps you track business performance, identify issues, and take action using real-time data and AI-powered insights.'],
  ['Can I compare performance over time?', 'Yes, you can view trends for the last 7 days or 30 days and compare them with previous periods.'],
  ['How do I log in?', 'You can log in using your PosX account credentials with secure authentication (SSO). You may also enable PIN or biometric login for quick access.']
];

const PROMPT_1 = 'Show Q1 procurement spend by supplier for 2023, 2024 and 2025.';
const PROMPT_2 = 'Break down Q1 purchasing costs by category for 2023, 2024 and 2025.';
const FOLLOW_UPS = ['Give top suppliers by category', 'Show delivery times'];
const CHIPS = ['Which products have low margins?', 'Show today vs yesterday sales comparison', 'Which Location has the highest sales drop ?'];
const Q1_HEAD = ['Category', 'Q1 2023', 'Q1 2024', 'Q1 2025', 'YoY'];
const ANSWERS = {
  [PROMPT_1]: {
    table: [['Supplier', ...Q1_HEAD.slice(1)],
      ['Quillbrook Foods', '$ 0.97M', '$ 1.11M', '$ 1.26M', '+13.5%'], ['Frostwick Foods', '$ 0.66M', '$ 0.84M', '$ 1.03M', '+22.6%'], ['Urban Stitch', '$ 0.37M', '$ 0.43M', '$ 0.52M', '+20.9%'],
      ['Zestmere Beverages', '$ 0.35M', '$ 0.37M', '$ 0.33M', '-10.8%'], ['Tamberley Foods', '$ 0.23M', '$ 0.27M', '$ 0.33M', '+22.2%'], ['BrightHome Supplies', '$ 0.19M', '$ 0.23M', '$ 0.30M', '+30.4%']],
    points: [['BrightHome Supplies shows the fastest procurement growth', 'Purchases increased by over 30% YoY, indicating strong expansion in cleaning products.'],
      ['Zestmere Beverages spend has declined', 'Lower purchase volume may reflect reduced demand for drinks or a shift toward alternative suppliers.'],
      ['Quillbrook Foods remains the highest procurement contributor', 'Procurement spend reached $1.26M in Q1 2025, largely driven by grocery demand.']],
    text: 'Procurement spend increased across most suppliers, with strong growth in frozen food and cleaning products. Supplier concentration remains highest with Quillbrook Foods and Frostwick Foods, while spend with Zestmere Beverages is slowing compared to previous periods.',
    next: FOLLOW_UPS
  },
  [PROMPT_2]: {
    table: [Q1_HEAD,
      ['Groceries', '$ 1.20M', '$ 1.38M', '$ 1.61M', '+16.7%'], ['Frozen', '$ 0.68M', '$ 0.91M', '$ 1.14M', '+25.3%'], ['Accessories', '$ 0.74M', '$ 0.82M', '$ 0.88M', '+7.3%'],
      ['Beverages', '$ 0.38M', '$ 0.41M', '$ 0.37M', '-9.8%'], ['Cleaning', '$ 0.21M', '$ 0.26M', '$ 0.32M', '+23.1%'], ['Total', '$ 3.21M', '$ 3.78M', '$ 4.32M', '+14.3%']],
    points: [['Frozen is the fastest growing category', 'Up 67.6% over 2 years ($0.68M → $1.14M), suggesting rising demand for frozen food or larger bulk orders.'],
      ['Beverage purchases are declining', 'The only category in the red at -9.8% YoY — likely impacted by overstocking or a shift in what customers drink.'],
      ['Groceries remain the largest category', 'At $1.61M in Q1 2025, groceries account for the largest share of spend — growing steadily at 16.7% YoY.']],
    text: 'Purchase spend grew from $3.21M to $4.32M over 3 Q1 periods, with the fastest growth in Frozen and Cleaning. Beverages is the only declining category, signalling a demand shift worth addressing in the Q3 procurement plan.',
    next: FOLLOW_UPS
  }
};
