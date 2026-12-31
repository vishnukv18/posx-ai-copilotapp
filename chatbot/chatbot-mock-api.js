/*
 * Mock backend for the assistant. FOR DEMO AND TESTING ONLY.
 *
 * It answers with the response shapes in ../mock-data/ (the proposed API
 * contract) so every message type can be tried before the real AI backend
 * exists. Replace it with the backend team's API client: same three methods,
 * same request and response shapes.
 *
 * All products, IDs and amounts are made up. Money is returned as
 * amount + "TENANT_DEFAULT" so the front end formats it with the tenant's
 * currency; there are no tax rates.
 */
(function (global) {
  'use strict';

  function id(p) { return p + '-' + Math.random().toString(36).slice(2, 8); }
  function now() { return new Date().toISOString(); }

  function wait(ms, signal) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(resolve, ms);
      if (signal) signal.addEventListener('abort', function () {
        clearTimeout(timer);
        var e = new Error('Aborted'); e.name = 'AbortError'; reject(e);
      });
    });
  }

  function envelope(type, content, extra, lang) {
    var m = {
      id: id('m'), role: 'bot', type: type, createdAt: now(),
      locale: lang === 'ar' ? 'ar' : 'en', direction: lang === 'ar' ? 'rtl' : 'ltr',
      content: content, actions: [], feedback: { enabled: true, value: null }
    };
    return Object.assign(m, extra || {});
  }


  // ---------------------------------------------------------------------------
  // Scenario library: more dummy answers for the demo. All names, numbers and
  // records are made up. Money is typed with currency TENANT_DEFAULT and tax is a
  // reference to the tenant's tax category: no rates, currencies or formats here.
  // Each scenario: match (regex on the lower-cased text), title (conversationTitle),
  // thinking (steps shown before the answer), answer(x) -> [messages].
  // x = { ar, lang, ctx, role, id, now }
  // ---------------------------------------------------------------------------
  function money(a) { return { kind: 'money', amount: a, currency: 'TENANT_DEFAULT' }; }
  function qty(v, uom) { return { kind: 'quantity', value: v, uom: uom }; }
  function ago(min) { return new Date(Date.now() - min * 60000).toISOString(); }

  var SCENARIOS = [
    {
      key: 'undo_cash_drop',
      match: /undo (a )?cash drop|reverse (a )?cash|cancel (a )?cash drop/,
      title: { en: 'Undo a cash drop' },
      answer: function () {
        return [['text', {
          text: 'A saved cash drop cannot be deleted. To correct it, record a Cash adjustment of the type "Cash in" for the same amount, with a reason such as "Correction of earlier drop". Both entries show on the Close Register report, so the drawer still balances.',
          source: 'Cash Adjustment'
        }]];
      }
    },
    {
      key: 'cash_drop',
      match: /drop cash|cash drop|cash adjust|pay ?out|petty cash|سحب نقد|إيداع نقد|تعديل النقد/,
      title: { en: 'Cash drop', ar: 'سحب النقد' },
      thinking: { en: ['Searching Help: Cash Adjustment', 'Checking your role permissions'], ar: ['البحث في المساعدة: تعديل النقد', 'التحقق من صلاحيات دورك'] },
      answer: function (x) {
        return [['steps', x.ar ? {
          intro: 'لسحب نقد من الدرج إلى الخزنة:',
          steps: [
            { text: 'من القائمة الجانبية، اختر تعديل النقد.' },
            { text: 'اختر النوع: سحب نقدي.' },
            { text: 'أدخل المبلغ والسبب.', detail: 'يظهر السبب في تقرير إغلاق الصندوق.' },
            { text: 'اضغط حفظ واطبع الإيصال إذا طُلب منك.' }
          ],
          outro: 'تُسجَّل عمليات السحب على هذا الجهاز وتظهر عند إغلاق الصندوق.',
          source: 'تعديل النقد'
        } : {
          intro: 'To move cash from the drawer to the safe:',
          steps: [
            { text: 'In the side menu, choose Cash Adjustment.' },
            { text: 'Choose the type: Cash drop.' },
            { text: 'Enter the amount and a reason.', detail: 'The reason shows on the Close Register report.' },
            { text: 'Press Save and print the slip if asked.' }
          ],
          outro: 'Cash drops are recorded against this register and counted when you close it.',
          source: 'Cash Adjustment',
          helpArticle: { route: '/help/pos/cash-adjustment' }
        }, { followUps: x.ar ? ['كيف أغلق الصندوق؟'] : ['How do I close the register?', 'Can I undo a cash drop?'] }]];
      }
    },
    {
      key: 'close_register',
      match: /close (the )?register|end of (the )?day|z ?report|close (the )?till|cash ?up|إغلاق الصندوق|أغلق الصندوق|نهاية اليوم/,
      title: { en: 'Close register', ar: 'إغلاق الصندوق' },
      thinking: { en: ['Searching Help: Close Register', 'Checking parked carts on this register', 'Writing the steps'], ar: ['البحث في المساعدة: إغلاق الصندوق', 'التحقق من السلال المعلّقة', 'كتابة الخطوات'] },
      answer: function (x) {
        return [['steps', x.ar ? {
          intro: 'لإغلاق الصندوق في نهاية الوردية:',
          steps: [
            { text: 'أكمل أو ألغِ أي سلة معلّقة.' },
            { text: 'من القائمة الجانبية، اختر إغلاق الصندوق.' },
            { text: 'عُدّ النقد في الدرج وأدخل المبلغ لكل طريقة دفع.' },
            { text: 'راجع الفرق، ثم اضغط إغلاق واطبع التقرير.' }
          ],
          outro: 'لا يمكن البيع على هذا الجهاز بعد الإغلاق حتى يُفتح الصندوق من جديد.',
          source: 'إغلاق الصندوق'
        } : {
          intro: 'To close the register at the end of a shift:',
          steps: [
            { text: 'Finish or cancel any parked carts.', detail: 'You have 2 parked carts on this register.' },
            { text: 'In the side menu, choose Close Register.' },
            { text: 'Count the cash in the drawer and enter the total for each payment method.' },
            { text: 'Check the difference, then press Close and print the report.' }
          ],
          outro: 'After closing, this register cannot sell until it is opened again.',
          source: 'Close Register',
          helpArticle: { route: '/help/pos/close-register' }
        }, { followUps: x.ar ? [] : ['What if the cash does not match?', 'How much did we sell today?'] }]];
      }
    },
    {
      key: 'cash_mismatch',
      match: /cash (does not|doesn't|dont|don't) match|\bshort\b|\bover ?age\b|difference in (the )?cash|variance/,
      title: { en: 'Cash difference' },
      answer: function () {
        return [['steps', {
          intro: 'If the counted cash does not match the expected amount:',
          steps: [
            { text: 'Count the drawer again, including coins and any notes under the tray.' },
            { text: 'Check for cash drops or cash in that were not recorded.' },
            { text: 'Check returns paid in cash and any sale paid with the wrong method.' },
            { text: 'If it still does not match, enter the counted amount and add a note.', detail: 'Your manager sees the difference and the note on the report.' }
          ],
          source: 'Close Register'
        }]];
      }
    },
    {
      key: 'sales_today',
      match: /sales today|sold today|today'?s sales|how much (did )?(we|i) (sell|sold)|takings|مبيعات اليوم/,
      title: { en: 'Sales today', ar: 'مبيعات اليوم' },
      thinking: { en: ['Reading Sales Report', 'Filtering Register 01 · Today', 'Adding up payment methods'], ar: ['قراءة تقرير المبيعات', 'تصفية الجهاز 01 · اليوم', 'جمع طرق الدفع'] },
      answer: function (x) {
        if (x.role !== 'manager') {
          return [['no_permission', x.ar ? {
            title: 'لا تملك صلاحية عرض تقارير المبيعات',
            text: 'اطلب من المسؤول منحك صلاحية عرض تقرير المبيعات.',
            requiredPermission: 'report.sales.view'
          } : {
            title: 'No access to sales reports',
            text: 'Ask your admin to grant access to the Sales report.',
            requiredPermission: 'report.sales.view'
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['lookup', {
          text: x.ar ? 'مبيعات اليوم على الجهاز 01:' : 'Sales today on Register 01:',
          asOf: x.now(),
          rows: [
            { label: x.ar ? 'صافي المبيعات' : 'Net sales', value: money(18452.6) },
            { label: x.ar ? 'عدد الإيصالات' : 'Receipts', value: qty(64) },
            { label: x.ar ? 'متوسط الإيصال' : 'Average receipt', value: money(288.32) },
            { label: x.ar ? 'نقدًا' : 'Cash', value: money(6210) },
            { label: x.ar ? 'بطاقة' : 'Card', value: money(11402.6) },
            { label: x.ar ? 'مرتجعات' : 'Returns', value: money(-840) }
          ],
          link: { label: x.ar ? 'فتح تقرير المبيعات' : 'Open Sales report', route: '/erp/reports/sales?range=today&terminal=REG-01' }
        }, { followUps: x.ar ? [] : ['Compare with yesterday', 'Top sellers today'] }]];
      }
    },
    {
      key: 'compare_yesterday',
      match: /compare (with|to) yesterday|vs\.? yesterday|than yesterday/,
      title: { en: 'Today vs yesterday' },
      thinking: { en: ['Reading Sales Report', 'Filtering 4 stores · Today vs Yesterday', 'Comparing totals'] },
      answer: function (x) {
        return [['lookup', {
          text: 'Today compared with the same time yesterday, all 4 stores:',
          asOf: x.now(),
          rows: [
            { label: 'Net sales today', value: money(73810.4) },
            { label: 'Net sales yesterday', value: money(69220.15) },
            { label: 'Receipts today', value: qty(251) },
            { label: 'Receipts yesterday', value: qty(244) }
          ],
          link: { label: 'Open Sales by store', route: '/erp/reports/sales-by-store?compare=yesterday' }
        }]];
      }
    },
    {
      key: 'discount',
      match: /discount|خصم/,
      title: { en: 'Discounts', ar: 'الخصومات' },
      thinking: { en: ['Checking your role permissions', 'Reading discount settings'], ar: ['التحقق من صلاحيات دورك', 'قراءة إعدادات الخصم'] },
      answer: function (x) {
        if (x.role !== 'manager') {
          return [['option_disabled', x.ar ? {
            feature: 'خصم أعلى من الحد المسموح',
            reason: 'دورك يسمح بخصم حتى 10% فقط على السطر. الخصم الأكبر يحتاج موافقة المدير.',
            settingsPath: ['الإعدادات', 'الأدوار', 'أمين الصندوق', 'حد الخصم'],
            userCanChange: false
          } : {
            feature: 'Discount above your limit',
            reason: 'Your role can give up to 10% off a line. A bigger discount needs a manager to approve it on this register.',
            settingsPath: ['Settings', 'Roles', 'Cashier', 'Discount limit'],
            userCanChange: false
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['steps', {
          intro: 'To give a discount on the Sell screen:',
          steps: [
            { text: 'For one item: select the line, then press More Options.' },
            { text: 'For the whole sale: press Add Discount under the cart.' },
            { text: 'Choose percent or amount, enter the value and a reason.' }
          ],
          outro: 'Discounts above a role\'s limit ask for manager approval on the register.',
          source: 'Discounts'
        }]];
      }
    },
    {
      key: 'reprint',
      match: /reprint|print (the )?(last )?receipt|copy of (the )?receipt|إعادة طباعة/,
      title: { en: 'Reprint a receipt', ar: 'إعادة طباعة إيصال' },
      answer: function (x) {
        return [['steps', x.ar ? {
          intro: 'لإعادة طباعة إيصال:',
          steps: [
            { text: 'لآخر إيصال: اضغط إعادة طباعة الإيصال أسفل شاشة البيع.' },
            { text: 'لإيصال أقدم: افتح سجل المبيعات وابحث برقم الإيصال.' },
            { text: 'افتح الإيصال واضغط طباعة.' }
          ]
        } : {
          intro: 'To reprint a receipt:',
          steps: [
            { text: 'Last receipt: press Reprint Receipt at the bottom of the Sell screen.' },
            { text: 'Older receipt: open Sales History and search by receipt number.' },
            { text: 'Open the receipt and press Print.' }
          ],
          outro: 'Reprints are marked "Copy" on the paper.',
          source: 'Sales History'
        }, { followUps: x.ar ? [] : ['The printer is not printing'] }]];
      }
    },
    {
      key: 'printer',
      match: /print(er)? (is )?not (printing|working)|printer|receipt (does not|doesn't) print|الطابعة/,
      title: { en: 'Printer not printing' },
      thinking: { en: ['Searching Help: Printers', 'Checking this register\'s printer setting'] },
      answer: function () {
        return [['steps', {
          intro: 'If the receipt printer does not print:',
          steps: [
            { text: 'Check the printer is on, has paper and the cover is closed.' },
            { text: 'Check the cable or network light on the printer.' },
            { text: 'In Settings › Devices, check this register uses the right printer.' },
            { text: 'Print a test page from Settings › Devices.' }
          ],
          outro: 'The sale is saved even if the receipt does not print. You can reprint it later.',
          source: 'Printers and devices',
          helpArticle: { route: '/help/pos/printers' }
        }]];
      }
    },
    {
      key: 'laybuy_payment',
      match: /laybuy payment|pay (a |the )?laybuy|laybuy settlement/,
      title: { en: 'Laybuy payment' },
      answer: function () {
        return [['steps', {
          intro: 'To take a payment on a laybuy:',
          steps: [
            { text: 'In the side menu, choose Laybuy Settlement.' },
            { text: 'Search for the customer or the laybuy number.' },
            { text: 'Enter the amount the customer is paying today.' },
            { text: 'Choose the payment method and press Pay.', detail: 'When the balance reaches zero, the items can be handed over.' }
          ],
          source: 'Laybuy Settlement'
        }]];
      }
    },
    {
      key: 'laybuy',
      match: /lay ?buy|lay-?by|layaway/,
      title: { en: 'Laybuy' },
      answer: function () {
        return [['text', {
          text: 'A laybuy lets a customer reserve items and pay over time. The items stay in the store until the balance is paid. Start one from the Sell screen with More › Laybuy, then take payments from Laybuy Settlement. Deposit and time limits come from your store settings.',
          source: 'Laybuy'
        }, { followUps: ['How do I take a laybuy payment?'] }]];
      }
    },
    {
      key: 'credit',
      match: /credit settlement|on account|account (balance|payment)|settle (a |the )?credit/,
      title: { en: 'Credit settlement' },
      answer: function () {
        return [['steps', {
          intro: 'To take a payment from a customer who buys on account:',
          steps: [
            { text: 'In the side menu, choose Credit Settlement.' },
            { text: 'Search for the customer.' },
            { text: 'Choose the open invoices the payment covers, or enter an amount.' },
            { text: 'Choose the payment method and press Settle.' }
          ],
          outro: 'Only customers with a credit account appear here.',
          source: 'Credit Settlement'
        }]];
      }
    },
    {
      key: 'price_change',
      match: /(change|update|edit|override) (the )?(selling )?price|price (change|override)/,
      title: { en: 'Change a price' },
      answer: function (x) {
        if (x.role !== 'manager') {
          return [['option_disabled', {
            feature: 'Price override',
            reason: 'Your role can\'t change prices at the till. A manager can approve an override on this sale, or change the price on the product.',
            settingsPath: ['Settings', 'Roles', 'Cashier', 'Price override'],
            userCanChange: false,
            setting: null
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['steps', {
          intro: 'You can change a price in two ways:',
          steps: [
            { text: 'For this sale only: tap the line in the cart, then More Options › Override price.' },
            { text: 'For good: open the product in Products › Pricing, change the price list entry and Save.', detail: 'New prices apply on the next sync of each register.' }
          ],
          source: 'Pricing'
        }]];
      }
    },
    {
      key: 'price_check',
      match: /price (of|for)|how much is|price check|details (of|for|about)|product details|سعر/,
      title: { en: 'Product details' },
      thinking: { en: ['Finding the product', 'Reading this store\'s price list'] },
      answer: function (x) {
        return [['lookup', {
          text: 'Dark Belgium Chocolate (ABC-12345-S-BL)',
          record: { type: 'Product', id: 'PRD-10021', display: 'Dark Belgium Chocolate', code: 'ABC-12345-S-BL' },
          asOf: x.now(),
          rows: [
            { label: 'Price at this store', value: money(213) },
            { label: 'Promotion', value: { kind: 'text', value: 'None today' } },
            { label: 'Tax category', value: { kind: 'reference', id: 'TAXCAT-STD', display: 'Standard' } },
            { label: 'In stock here', value: qty(18, 'Each') }
          ],
          link: { label: 'Open product', route: '/erp/products/PRD-10021' }
        }]];
      }
    },
    {
      key: 'tax',
      match: /\btax\b|\bvat\b|\bgst\b|ضريبة/,
      title: { en: 'Tax on a product', ar: 'الضريبة' },
      answer: function (x) {
        return [['text', x.ar ? {
          text: 'تأتي الضريبة من فئة الضريبة المحددة لكل منتج في إعدادات المستأجر، وتختلف حسب الدولة. لا أستطيع ذكر نسبة محددة هنا. افتح المنتج لترى فئة الضريبة، أو اسأل المسؤول عن إعدادات الضريبة.'
        } : {
          text: 'Tax comes from the tax category set on each product, and the rates are set up for your company and country. I can\'t quote a rate here. Open the product to see its tax category, or ask your admin about the tax settings.',
          helpArticle: { label: 'Open tax categories', route: '/settings/tax/categories' }
        }]];
      }
    },
    {
      key: 'barcode',
      match: /barcode|item not found|product not found|can'?t find (the |this )?(item|product)|scan/,
      title: { en: 'Item not found' },
      answer: function () {
        return [['steps', {
          intro: 'If a scanned item is not found:',
          steps: [
            { text: 'Type the barcode into the search box to check it scanned correctly.' },
            { text: 'Search by the product name instead.' },
            { text: 'If the product exists but has no barcode, a manager can add it on the product screen.' },
            { text: 'If the product does not exist, it must be created before it can be sold.' }
          ],
          source: 'Searching for products'
        }]];
      }
    },
    {
      key: 'offline',
      match: /offline|no internet|internet (is )?down|sync/,
      title: { en: 'Selling offline' },
      answer: function () {
        return [['text', {
          text: 'The POS keeps selling when the internet is down. Sales are saved on this register and sent to the server when the connection is back; the sync icon in the header shows how many are waiting. Card payments may not work offline, depending on your card terminal.',
          source: 'Working offline'
        }]];
      }
    },
    {
      key: 'approve_po',
      match: /approve|approval/,
      title: { en: 'Approving a purchase order' },
      thinking: { en: ['Reading this purchase order', 'Checking your approval limit'] },
      answer: function (x) {
        var rec = x.ctx.record && x.ctx.record.type === 'PurchaseOrder' ? x.ctx.record.display : 'this purchase order';
        if (x.role !== 'manager') {
          return [['option_disabled', {
            feature: 'Approve',
            reason: 'You can\'t approve ' + rec + ' because its total is above your approval limit. It needs a user with a higher limit.',
            settingsPath: ['Settings', 'Users', 'Approval limits'],
            userCanChange: false
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['steps', {
          intro: 'To approve ' + rec + ':',
          steps: [
            { text: 'Check the supplier, items and quantities.' },
            { text: 'Press Approve at the top of the order.' },
            { text: 'Add a note if your process asks for one.' }
          ],
          outro: 'After approval the order can be sent to the supplier. It can no longer be edited without reopening it.',
          source: 'Purchase orders'
        }]];
      }
    },
    {
      key: 'low_stock',
      match: /low (on )?stock|reorder|running out|out of stock items|below minimum/,
      title: { en: 'Low stock' },
      thinking: { en: ['Reading stock levels · Main Warehouse', 'Comparing with reorder levels'] },
      answer: function (x) {
        return [['lookup', {
          text: '4 products are below their reorder level at Main Warehouse',
          asOf: x.now(), table: { columns: ['Product', 'On hand'] }, 
          rows: [
            { label: 'Sample Mineral Water 500 ml', value: qty(12, 'Each') },
            { label: 'Dark Belgium Chocolate', value: qty(18, 'Each') },
            { label: 'Sample Orange Juice 1 L', value: qty(6, 'Each') },
            { label: 'Sample Paper Bags', value: qty(40, 'Each') }
          ],
          link: { label: 'Open reorder report', route: '/erp/reports/reorder?warehouse=MAIN' }
        }, { followUps: ['How do I create a purchase order?'] }]];
      }
    },
    {
      key: 'create_po',
      match: /create (a )?(new )?(po|purchase order)|new purchase order|raise (a )?po/,
      title: { en: 'New purchase order' },
      answer: function () {
        return [['steps', {
          intro: 'To create a purchase order:',
          steps: [
            { text: 'Go to Purchase › Purchase Orders and press New.' },
            { text: 'Choose the supplier and the warehouse to deliver to.' },
            { text: 'Add products and quantities.', detail: 'Prices fill in from the supplier\'s price list; you can change them.' },
            { text: 'Save as draft, or press Submit for approval.' }
          ],
          source: 'Purchase orders',
          helpArticle: { route: '/help/erp/purchase-orders' }
        }]];
      }
    },
    {
      key: 'refund_method',
      match: /refund (to|on|with|by) (a )?(different|another|other)|different payment method|refund (to|on) (a )?(card|cash)|change (the )?refund method/,
      title: { en: 'Refund to another method' },
      thinking: { en: ['Reading return settings for this store', 'Checking your role'] },
      answer: function (x) {
        return [['text', {
          text: 'By default a refund goes back to the method the customer paid with. Refunding to a different method (for example a card sale refunded as cash) is allowed only if your store turns on "Allow refund to other payment method". If it is off, the Return screen shows only the original method.',
          source: 'Returns'
        }, { followUps: ['How do I do a return?', 'How do I do an exchange?'] }]];
      }
    },
    {
      key: 'exchange',
      match: /exchange|swap (an |the )?item|change (an |the )?item|استبدال/,
      title: { en: 'Exchange an item', ar: 'استبدال منتج' },
      thinking: { en: ['Searching Help: Exchange', 'Writing the steps'], ar: ['البحث في المساعدة: الاستبدال', 'كتابة الخطوات'] },
      answer: function (x) {
        if (x.ar) return [['steps', {
          intro: 'لاستبدال منتج:',
          steps: [
            { text: 'في شاشة البيع، اضغط استبدال.' },
            { text: 'ابحث عن الإيصال الأصلي واختر المنتج المرتجع.' },
            { text: 'أضف المنتج الجديد إلى السلة.' },
            { text: 'ادفع الفرق أو أرجعه للعميل.' }
          ],
          source: 'الاستبدال'
        }]];
        return [['steps', {
          intro: 'To exchange an item:',
          steps: [
            { text: 'On the Sell screen, press Exchange.' },
            { text: 'Find the original receipt and choose the item coming back.' },
            { text: 'Add the new item to the cart.' },
            { text: 'Take or refund the difference.', detail: 'If the new item costs the same, there is nothing to pay.' }
          ],
          source: 'Exchange',
          helpArticle: { route: '/help/pos/exchange' }
        }, { followUps: ['Can I refund to a different payment method?'] }]];
      }
    },
    {
      key: 'void_sale',
      match: /\bvoid\b|cancel (the |a |this )?(sale|receipt|invoice|order)|delete (the |a )?(sale|receipt)|remove (all|every) (items|lines)/,
      title: { en: 'Void a sale' },
      thinking: { en: ['Checking your role', 'Reading void rules for this register'] },
      answer: function (x) {
        if (x.role !== 'manager') {
          return [['option_disabled', {
            feature: 'Void sale',
            reason: 'Your role can remove lines from the cart but can\'t void a completed sale. A supervisor needs to do it, or approve it on this register.',
            settingsPath: ['Settings', 'Roles', 'Cashier', 'Void sale'],
            userCanChange: false,
            setting: null
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['steps', {
          intro: 'To void a completed sale:',
          steps: [
            { text: 'Open Sales History and find the receipt.' },
            { text: 'Press Void and choose a reason.' },
            { text: 'Confirm. Payments are reversed with their original method.' }
          ],
          outro: 'A sale can only be voided on the day it was made, before the register is closed. After that, use a return.',
          source: 'Sales History'
        }]];
      }
    },
    {
      key: 'split_payment',
      match: /split (the )?(payment|bill|tender)|two payment|pay (with|by|using) (two|2|multiple|more than one)|part (cash|card)|half (cash|card)|more than one payment/,
      title: { en: 'Split payment' },
      answer: function () {
        return [['steps', {
          intro: 'To take one sale with more than one payment method:',
          steps: [
            { text: 'Press Pay.' },
            { text: 'Choose the first method and type the amount it covers.' },
            { text: 'Choose the next method. The remaining amount fills in for you.' },
            { text: 'Press Complete when the balance is zero.' }
          ],
          source: 'Payments'
        }]];
      }
    },
    {
      key: 'open_register',
      match: /open (the |my )?(register|till|shift)|start (my |the |a )?shift|opening (float|balance|cash)|\bfloat\b/,
      title: { en: 'Open the register' },
      answer: function () {
        return [['steps', {
          intro: 'To open the register at the start of a shift:',
          steps: [
            { text: 'Sign in and choose the register.' },
            { text: 'Count the opening cash in the drawer.' },
            { text: 'Enter the counted amount as the opening float and press Open.' }
          ],
          outro: 'If the float differs from what the last shift left, add a note so your manager can see why.',
          source: 'Open Register'
        }, { followUps: ['How do I close the register?'] }]];
      }
    },
    {
      key: 'gift_voucher',
      match: /gift (card|voucher|certificate)|voucher|store credit|قسيمة/,
      title: { en: 'Gift vouchers', ar: 'قسائم الهدايا' },
      answer: function (x) {
        if (x.ar) return [['steps', {
          intro: 'لقبول قسيمة هدية:',
          steps: [
            { text: 'اضغط دفع واختر قسيمة.' },
            { text: 'امسح رمز القسيمة أو اكتبه.' },
            { text: 'يظهر الرصيد المتاح. أدخل المبلغ وأكمل الدفع.' }
          ],
          source: 'المدفوعات'
        }]];
        return [['steps', {
          intro: 'To take payment with a gift voucher:',
          steps: [
            { text: 'Press Pay and choose Voucher.' },
            { text: 'Scan or type the voucher code.' },
            { text: 'The available balance shows. Enter the amount to use and complete the sale.', detail: 'Any balance left stays on the voucher.' }
          ],
          outro: 'If Voucher is missing on the payment screen, it is not set up as a payment method for this register.',
          source: 'Payments'
        }]];
      }
    },
    {
      key: 'receipt_send',
      match: /(email|e-mail|whatsapp|sms|text) (the |a )?receipt|send (the |a )?receipt|digital receipt|e-?receipt/,
      title: { en: 'Send a receipt' },
      thinking: { en: ['Reading receipt settings for this store'] },
      answer: function (x) {
        var canChange = x.role === 'manager';
        return [['option_disabled', {
          feature: 'Send receipt by email or message',
          reason: 'Digital receipts are turned off for this store, so the payment screen only offers Print.',
          settingsPath: ['Settings', 'Store', 'Receipts', 'Digital receipts'],
          userCanChange: canChange,
          setting: canChange ? { route: '/settings/store/receipts' } : null
        }, { actions: [canChange
          ? { id: x.id('act'), action: 'open_setting', style: 'primary' }
          : { id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
      }
    },
    {
      key: 'add_customer',
      match: /(add|create|new|register) (a )?(new )?customer|customer (sign ?up|registration)/,
      title: { en: 'Add a customer' },
      answer: function () {
        return [['steps', {
          intro: 'To add a customer while selling:',
          steps: [
            { text: 'Press Walk-in customer at the top of the cart.' },
            { text: 'Press New customer.' },
            { text: 'Enter at least the name and mobile number, then Save.' }
          ],
          outro: 'The customer is now on the sale, and loyalty points (if your store uses them) count from this sale.',
          source: 'Customers'
        }]];
      }
    },
    {
      key: 'customer_history',
      match: /customer('?s)? (history|purchases|last purchase)|what did (this|the) customer buy|last purchase/,
      title: { en: 'Customer purchases' },
      thinking: { en: ['Reading Sales History for this customer', 'Picking the latest receipts'] },
      answer: function (x) {
        return [['lookup', {
          text: 'Last 3 purchases for Sample Customer A',
          asOf: x.now(), table: { columns: ['Receipt', 'Total'] }, 
          rows: [
            { label: 'RCP-10482 · 3 days ago', value: money(412.5) },
            { label: 'RCP-10211 · 2 weeks ago', value: money(96) },
            { label: 'RCP-09877 · 1 month ago', value: money(1250.75) }
          ],
          link: { label: 'Open in Sales History', route: '/pos/sales-history?customer=CUST-0042' }
        }]];
      }
    },
    {
      key: 'forgot_pin',
      match: /forgot (my )?(password|pin|passcode)|reset (my )?(password|pin)|locked out|can'?t (log|sign) ?in/,
      title: { en: 'Sign-in help' },
      answer: function () {
        return [['text', {
          text: 'I can\'t see or reset passwords or PINs. Ask your manager or admin to reset it in Settings › Users. Never share your PIN in this chat.'
        }, { actions: [], feedback: { enabled: false, value: null } }]];
      }
    },
    {
      key: 'stock_transfer',
      match: /transfer (the )?stock|stock transfer|move stock|send stock to|نقل المخزون/,
      title: { en: 'Stock transfer' },
      answer: function () {
        return [['steps', {
          intro: 'To move stock between warehouses or stores:',
          steps: [
            { text: 'Go to Inventory › Stock Transfer and press New.' },
            { text: 'Choose the From and To locations.' },
            { text: 'Add the products and quantities.' },
            { text: 'Press Send. The receiving store confirms when it arrives.' }
          ],
          source: 'Stock Transfer',
          helpArticle: { route: '/help/erp/stock-transfer' }
        }]];
      }
    },
    {
      key: 'goods_receipt',
      match: /receive (the )?(goods|stock|order|delivery|po)|goods receipt|\bgrn\b|delivery (has )?arrived/,
      title: { en: 'Receive goods' },
      answer: function (x) {
        var rec = x.ctx.record && x.ctx.record.type === 'PurchaseOrder' ? x.ctx.record.display : 'the purchase order';
        return [['steps', {
          intro: 'To receive goods against ' + rec + ':',
          steps: [
            { text: 'Open ' + rec + ' and press Receive.' },
            { text: 'Check each line against the delivery note and change quantities that differ.' },
            { text: 'Enter batch or expiry details if the product asks for them.' },
            { text: 'Press Complete. Stock updates straight away.' }
          ],
          source: 'Goods Receipt'
        }]];
      }
    },
    {
      key: 'supplier_balance',
      match: /supplier (balance|statement|account)|how much do we owe|accounts payable|\bpayables?\b/,
      title: { en: 'Supplier balance' },
      thinking: { en: ['Reading supplier ledger', 'Ageing open invoices'] },
      answer: function (x) {
        if (x.role !== 'manager') {
          return [['no_permission', {
            title: 'No access to supplier accounts',
            text: 'Ask your admin for access to Accounts payable.',
            requiredPermission: 'finance.payables.view'
          }, { actions: [{ id: x.id('act'), action: 'ask_admin', style: 'secondary' }] }]];
        }
        return [['lookup', {
          text: 'Open balance for Sample Supplier Co.:',
          asOf: x.now(),
          rows: [
            { label: 'Not yet due', value: money(24800) },
            { label: '1–30 days overdue', value: money(6350.4) },
            { label: '31–60 days overdue', value: money(0) },
            { label: 'Total owed', value: money(31150.4) }
          ],
          link: { label: 'Open supplier statement', route: '/erp/finance/suppliers/SUP-0007/statement' }
        }]];
      }
    },
    {
      key: 'stock_count',
      match: /stock ?take|stock count|physical (inventory|count)|cycle count|count (the )?stock|جرد/,
      title: { en: 'Stock count', ar: 'جرد المخزون' },
      answer: function (x) {
        if (x.ar) return [['steps', {
          intro: 'لإجراء جرد للمخزون:',
          steps: [
            { text: 'من المخزون، اختر جرد المخزون واضغط جديد.' },
            { text: 'اختر المستودع والمنتجات المراد عدّها.' },
            { text: 'أدخل الكميات المعدودة.' },
            { text: 'راجع الفروقات ثم اضغط اعتماد.' }
          ],
          source: 'جرد المخزون'
        }]];
        return [['steps', {
          intro: 'To do a stock count:',
          steps: [
            { text: 'Go to Inventory › Stock Count and press New.' },
            { text: 'Choose the warehouse and the products or categories to count.' },
            { text: 'Enter the counted quantities, or scan items with a handheld.' },
            { text: 'Review the differences and press Post.', detail: 'Posting adjusts stock to the counted quantities.' }
          ],
          source: 'Stock Count'
        }]];
      }
    },
    {
      key: 'expiry',
      match: /expir(y|ing|ed|es)|best before|near(ing)? expiry|batch(es)? (about )?to expire/,
      title: { en: 'Expiring stock' },
      thinking: { en: ['Reading batch expiry dates · Main Warehouse', 'Filtering the next 30 days'] },
      answer: function (x) {
        return [['lookup', {
          text: '3 batches expire in the next 30 days at Main Warehouse',
          asOf: x.now(), table: { columns: ['Batch', 'Quantity'] }, 
          rows: [
            { label: 'Fresh Milk 1 L · batch B-2291', value: qty(36, 'Each') },
            { label: 'Greek Yogurt 500 g · batch B-2304', value: qty(18, 'Each') },
            { label: 'Sourdough Loaf · batch B-2310', value: qty(12, 'Each') }
          ],
          link: { label: 'Open expiry report', route: '/erp/reports/expiry?days=30&warehouse=MAIN' }
        }, { followUps: ['How do I do a stock count?'] }]];
      }
    },
    {
      key: 'shift_report',
      match: /x ?report|shift report|mid[- ]?day report|sales so far/,
      title: { en: 'Shift report' },
      thinking: { en: ['Reading this shift on Register 01'] },
      answer: function (x) {
        return [['lookup', {
          text: 'This shift on Register 01 so far:',
          asOf: x.now(),
          rows: [
            { label: 'Opened', value: { kind: 'dateTime', value: ago(312) } },
            { label: 'Receipts', value: qty(41) },
            { label: 'Expected cash in drawer', value: money(4385.5) },
            { label: 'Cash drops', value: money(2000) }
          ],
          link: { label: 'Print X report', route: '/pos/close-register?print=x' }
        }]];
      }
    },
    {
      key: 'greeting',
      match: /^(hi|hello|hey|good (morning|afternoon|evening)|مرحبا|السلام عليكم)\b/,
      answer: function (x) {
        return [['text', x.ar
          ? { text: 'مرحبًا! كيف يمكنني مساعدتك في هذه الشاشة؟' }
          : { text: 'Hello! What can I help you with on ' + (x.ctx.screenTitle || 'this screen') + '?' },
          { followUps: x.ar ? [] : ['How do I do a return?', 'How do I close the register?'], feedback: { enabled: false, value: null } }]];
      }
    },
    {
      key: 'thanks',
      match: /^(thanks|thank you|cheers|ok thanks|شكرا)/,
      answer: function (x) {
        return [['text', x.ar ? { text: 'على الرحب والسعة.' } : { text: 'You\'re welcome.' }, { feedback: { enabled: false, value: null } }]];
      }
    },
    {
      key: 'out_of_scope',
      match: /weather|joke|football|news|stock market|bitcoin|recipe/,
      answer: function () {
        return [['text', {
          text: 'I can only help with POSX: how to do things on a screen, what a message means, why an option is missing, and simple lookups.'
        }, { feedback: { enabled: false, value: null } }]];
      }
    }
  ];

  // When nothing matches, answer for the screen the user is on.
  var SCREEN_HINTS = {
    'pos.return': 'return',
    'pos.cash-adjustment': 'cash drop',
    'pos.close-register': 'close register',
    'pos.laybuy-settlement': 'laybuy payment',
    'pos.credit-settlement': 'credit settlement',
    'pos.sales-history': 'reprint'
  };
  // ---------- Goods Receipt backend data (made up) ----------
  var GR_DATA = {
    vendor: { id: 'VEN-0142', name: 'Any Time Traders', priceList: 'General Price List', paymentTermsDays: 30,
      openBalance: 245600, overdue: 38250, notYetDue: 207350 },
    openPurchaseOrders: [
      { id: 'PO-5521', display: 'PO 5521', date: '2026-12-10', product: 'Dark Belgian Assorted Chocolate', ordered: 400, received: 0, uom: 'Each', unitPrice: 250.5 },
      { id: 'PO-5534', display: 'PO 5534', date: '2026-12-14', product: 'Hazelnut Praline Box', ordered: 120, received: 0, uom: 'Box', unitPrice: 610 }
    ],
    priceHistory: [
      { receipt: 'GR-1041', date: '2026-12-02', unitPrice: 248 },
      { receipt: 'GR-1033', date: '2026-11-18', unitPrice: 249.3 },
      { receipt: 'GR-1027', date: '2026-11-03', unitPrice: 250 }
    ],
    recentReceipts: [
      { id: 'GR-1045', date: '2026-12-15', vendor: 'Any Time Traders', total: 62480, status: 'Completed' },
      { id: 'GR-1044', date: '2026-12-13', vendor: 'Sample Supplier Co.', total: 18240.5, status: 'Completed' },
      { id: 'GR-1043', date: '2026-12-11', vendor: 'Any Time Traders', total: 1250.75, status: 'Draft' },
      { id: 'GR-1042', date: '2026-12-09', vendor: 'Coastal Foods', total: 44910, status: 'Completed' }
    ],
    drafts: [
      { id: 'GR-1043', date: '2026-12-11', vendor: 'Any Time Traders', total: 1250.75 },
      { id: 'GR-1039', date: '2026-12-06', vendor: 'Coastal Foods', total: 9800 }
    ],
    warehouses: ['Osbro India Warehouse', 'Main Branch Calicut Store', 'Kannur Back Store'],
    // Product master for the line on screen
    product: { id: 'PRD-20311', name: 'Dark Belgian Assorted Chocolate Box 250 g', code: 'DBA-250-BX', uom: 'Each',
      sellPrice: 349, reorderLevel: 150, avgDailySales: 14 },
    // Stock on hand by warehouse, before this receipt
    stock: [
      { warehouse: 'Osbro India Warehouse', onHand: 86 },
      { warehouse: 'Main Branch Calicut Store', onHand: 42 },
      { warehouse: 'Kannur Back Store', onHand: 0 }
    ],
    // What other vendors charge for the same product
    vendorPrices: [
      { vendor: 'Any Time Traders', unitPrice: 250.5, source: 'This receipt', date: '2026-12-17' },
      { vendor: 'Sample Supplier Co.', unitPrice: 246, source: 'Quote Q-0098', date: '2026-12-01', minQty: 500 },
      { vendor: 'Coastal Foods', unitPrice: 255, source: 'GR-1036', date: '2026-11-21' }
    ],
    // This vendor's delivery record (last 6 receipts)
    delivery: { receipts: 6, onTime: 5, avgLeadDays: 4.2, shortDeliveries: 1, lastShort: { receipt: 'GR-1027', short: 20 } },
    // Returns to this vendor
    vendorReturns: [
      { id: 'RTV-0211', date: '2026-11-20', qty: 12, reason: 'Damaged in transit', value: 2976, status: 'Credit note received' },
      { id: 'RTV-0198', date: '2026-10-05', qty: 5, reason: 'Expired on arrival', value: 1240, status: 'Waiting for credit note' }
    ],
    // Vendor invoice numbers already used on receipts from this vendor
    usedInvoiceNos: [
      { no: 'ATT/2026/1188', receipt: 'GR-1027' },
      { no: 'ATT/2026/1204', receipt: 'GR-1033' },
      { no: 'ATT/2026/1231', receipt: 'GR-1041' }
    ],
    overReceiptTolerance: 0.02   // more than 2 % over the PO needs a manager's approval
  };
  function usedInvoice(no) {
    if (!no) return null;
    var k = String(no).trim().toLowerCase();
    return GR_DATA.usedInvoiceNos.filter(function (u) { return u.no.toLowerCase() === k; })[0] || null;
  }
  function addDays(iso, n) { var t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

  // ---------- Dashboard (Home) backend data (made up) ----------
  // The figures on the dashboard come from the screen (context.screenData); this adds what the
  // dashboard doesn't show: stock alerts, expiring batches, approvals, overdue bills, and why a
  // category moved today.
  var DASH_DATA = {
    lowStock: [
      { id: 'PRD-10422', product: '7up 500 ml', store: 'Main Branch Calicut', onHand: 4, reorderLevel: 48, uom: 'Each' },
      { id: 'PRD-10871', product: 'Fresh Milk 1 L', store: 'Kannur', onHand: 6, reorderLevel: 30, uom: 'Each' }
    ],
    expiring: [{ product: 'Fresh Curd 400 g', batch: 'B-2291', store: 'Kannur', qty: 24, uom: 'Each', expiresInDays: 2 }],
    pendingApprovals: [{ id: 'PO-5534', display: 'PO 5534', vendor: 'Sample Supplier Co.', total: 73200 }],
    overdueBills: [{ id: 'BILL-0877', vendor: 'Coastal Foods', amount: 44910, daysOverdue: 6 }],
    // Today vs yesterday at the same time, Main Branch Calicut
    categoryMove: { category: 'Beverages', store: 'Main Branch Calicut', today: 9840, yesterday: 19620, cause: '7up 500 ml has been almost out of stock there since about 11 AM' }
  };
  // Demo wording: the real definitions must come from the product owner.
  var DASH_TERMS = {
    total: { name: 'Total Sales', text: 'Total Sales is the value of all sales in the selected period and locations, including Laybuy sales, minus returns.' },
    customers: { name: 'New Customers', text: 'New Customers counts customers whose first purchase was in the selected period.' },
    unique: { name: 'Unique Products Sold', text: 'Unique Products Sold counts how many different products were sold at least once in the selected period. A product sold 50 times counts once.' },
    peak: { name: 'Peak Hour Sales', text: 'Peak Hour Sales is the Total Sales of the busiest single hour in the selected period.' },
    laybuy: { name: 'Laybuy', text: 'Laybuy is a sale the customer pays for in parts; the goods are handed over when it is fully paid. On the chart it is shown separately from ordinary Sales.' },
    type: { name: 'Sales By Sales Type', text: 'Sales By Sales Type shows, for each hour of the day, the value of ordinary Sales, Laybuy sales and Returns.' }
  };

  function dashboardReply(text, ctx, roleName) {
    var sd = ctx.screenData || {};
    var k = sd.kpis || {};
    var prev = (sd.previous || {}).kpis || {};
    var period = (sd.period || {}).label || 'Today';
    var isToday = (sd.period || {}).key === 'today';
    var where = sd.location || 'all locations';
    var manager = roleName === 'manager';
    function out(title, list) { return { title: { en: title }, list: list }; }
    function change(a, b) { return b ? (a - b) / b : 0; }
    function pctWord(x) { return Math.round(Math.abs(x) * 100) + '%'; }
    var nofb = { enabled: false, value: null };

    // Vague: "what should I do", "what now", "help me" -> what needs attention
    if (/what (should|do|can|shall) i (do|look at|check)|what now|what next|^help\b|help me|what to do|anything (wrong|urgent|important)|needs? (my )?attention|to ?do list|urgent|priorit/.test(text) &&
        !/mean|definition|total sales|peak|laybuy|unique|new customer/.test(text)) {
      var items = [];
      DASH_DATA.lowStock.forEach(function (s) {
        items.push({ text: s.product + ' is almost out at ' + s.store + ': ' + s.onHand + ' left, reorder level ' + s.reorderLevel + '.',
          detail: s.product === '7up 500 ml' ? 'It is the top seller this month. Raise a purchase order, or move stock from Kannur.' : 'Raise a purchase order before it runs out.' });
      });
      DASH_DATA.expiring.forEach(function (b) {
        items.push({ text: b.product + ' batch ' + b.batch + ' at ' + b.store + ' expires in ' + b.expiresInDays + ' days (' + b.qty + ' left).', detail: 'Sell this batch first.' });
      });
      if (manager) {
        DASH_DATA.pendingApprovals.forEach(function (p) { items.push({ text: p.display + ' from ' + p.vendor + ' is waiting for your approval.' }); });
        DASH_DATA.overdueBills.forEach(function (b) { items.push({ text: 'Bill ' + b.id + ' from ' + b.vendor + ' is ' + b.daysOverdue + ' days overdue.' }); });
      }
      var drafts = GR_DATA.drafts;
      items.push({ text: drafts.length + ' goods receipts are still drafts: ' + drafts.map(function (d) { return d.id; }).join(' and ') + '.', detail: 'Their stock is not added until they are completed.' });
      if (isToday && !k.totalSales) items.unshift({ text: 'No sales have been recorded today yet at ' + where + '.', detail: 'If the registers are open and selling, check that they are online.' });
      return out('Needs attention', [envelope('steps', {
        intro: 'Here is what needs attention, most urgent first:',
        steps: items,
        source: null
      }, { followUps: ['Show low stock items', isToday ? 'Why are sales different from yesterday?' : 'How are sales compared with before?'] })]);
    }

    // What does a figure mean
    var term = /peak/.test(text) ? 'peak' : /unique|different products/.test(text) ? 'unique' : /new customer/.test(text) ? 'customers'
      : /sales (by )?type|sales type/.test(text) ? 'type' : /laybuy|lay-?by/.test(text) ? 'laybuy' : /total sales/.test(text) ? 'total' : null;
    if (term && /mean|what is|what'?s|what are|define|definition|include|calculat|count|how is|explain/.test(text)) {
      var tm = DASH_TERMS[term];
      var now2 = term === 'peak' ? (k.peakHour ? ' For ' + period + ' at ' + where + ', the busiest hour was ' + k.peakHour + '.' : ' There are no sales in ' + period + ' yet, so it shows zero.')
        : term === 'total' ? ' It follows the period tab and the location you choose at the top.' : '';
      return out(tm.name, [envelope('text', { text: tm.text + now2 }, { followUps: term === 'peak' ? ['Why are sales different from yesterday?'] : ['What does Peak Hour Sales mean?'] })]);
    }

    // Why is everything zero / empty
    if (/\b(zero|0|empty|blank|nothing)\b|no (sales|data)|not showing/.test(text) && /why|how come|showing|shows|is it/.test(text)) {
      if (k.totalSales) return out('Dashboard figures', [envelope('text', {
        text: 'The figures aren\'t empty: ' + period + ' at ' + where + ' has sales. If one chart looks empty, check its title: the category and product charts always show the Current Month.'
      })]);
      return out('Dashboard shows zero', [envelope('steps', {
        intro: 'Total Sales is zero because no sales are recorded for ' + period + ' at ' + where + '. Usually one of these:',
        steps: [
          { text: isToday ? 'No sale has been completed yet today.' : 'There were no sales in this period.' },
          { text: sd.location ? 'The location filter is set to ' + sd.location + '. Choose No Locations Selected to include every location.' : 'Check the location menu at the top right.' },
          { text: 'A register is offline: its sales appear here once it is back online and has synced.' }
        ]
      }, { followUps: ['What needs my attention today?'] })]);
    }

    // Location filter
    if (/no locations? selected|locations?|stores?|branch/.test(text) && !/compare|vs|versus|why|sales (are|is) (down|up|low|high)/.test(text)) {
      return out('Location filter', [envelope('steps', {
        intro: sd.location
          ? 'The dashboard shows only ' + sd.location + '. To change it:'
          : 'No location is selected, so the figures include every location you can see: ' + (sd.locations || []).join(' and ') + '. To show one location:',
        steps: [
          { text: 'Open the location menu at the top right (it shows "' + (sd.location || 'No Locations Selected') + '").' },
          { text: 'Choose the location. The figures and the Sales By Sales Type chart update straight away.' }
        ]
      })]);
    }

    // Compare with yesterday / why down or up / how are we doing
    if (/why .*(sales|figures|numbers).*(down|up|low|high|less|more|lower|higher|different|drop)|compare|vs\.?|versus|than (yesterday|last)|how (are|did) we (doing|do)|how('?s| is) (business|it going|today)|sales (are )?(down|up|low|dropp)|dropped/.test(text)) {
      var ch = change(k.totalSales, prev.totalSales);
      var rows = [
        { label: period + (isToday ? ' so far' : ''), value: money(k.totalSales) },
        { label: (sd.previous || {}).label || 'Before', value: money(prev.totalSales || 0) },
        { label: 'Change', value: { kind: 'percent', value: ch } }
      ];
      (sd.byStore || []).forEach(function (s) { rows.push({ label: s.store, value: { kind: 'percent', value: change(s.totalSales, s.previous) } }); });
      var card = envelope('lookup', { text: 'Total Sales at ' + where, subtitle: period + ' compared with ' + ((sd.previous || {}).label || 'before').replace(/^Y/, 'y'), asOf: now(), rows: rows,
        link: { label: 'Open sales report', route: '/erp/reports/sales' } });
      var why;
      if (!k.totalSales) why = 'There are no sales in ' + period + ' yet, so it can\'t be compared.';
      else if (isToday && ch < 0 && (!sd.location || sd.location === DASH_DATA.categoryMove.store)) {
        var m = DASH_DATA.categoryMove;
        why = 'Sales are down ' + pctWord(ch) + (sd.location ? '' : ', mostly at ' + m.store) + '. ' + m.category + ' sold about half of yesterday\'s amount there, because ' + m.cause + ' (' + DASH_DATA.lowStock[0].onHand + ' left).' + (sd.location ? '' : ' Kannur is close to yesterday.');
      } else {
        why = 'Total Sales is ' + (ch < 0 ? 'down ' : 'up ') + pctWord(ch) + ' compared with ' + ((sd.previous || {}).label || 'before') + '. New Customers ' + k.newCustomers + ' (was ' + (prev.newCustomers || 0) + ').';
      }
      return out('Sales compared', [card, envelope('text', { text: why }, { feedback: nofb, followUps: ['What needs my attention today?', 'Show low stock items'] })]);
    }

    // Top products / categories
    if (/top|best ?sell|most sold|popular|selling (products|items)|categor/.test(text)) {
      if (/categor/.test(text)) {
        return out('Top categories', [envelope('lookup', { text: 'Top categories by sales', subtitle: 'Current Month', asOf: now(),
          table: { columns: ['Category', 'Sales'], ranked: true },
          rows: (sd.topCategories || []).slice(0, 5).map(function (c) { return { label: c.name, value: money(c.sales) }; }),
          link: { label: 'Open sales report', route: '/erp/reports/sales-by-category' } })]);
      }
      return out('Top sellers', [envelope('lookup', { text: 'Top selling products', subtitle: 'Current Month', asOf: now(),
        table: { columns: ['Product', 'Units sold'], ranked: true },
        rows: (sd.topProducts || []).map(function (p) { return { label: p.name, value: qty(p.units) }; }),
        link: { label: 'Open sales report', route: '/erp/reports/sales-by-product' } }),
        envelope('text', { text: (sd.topProducts || [{}])[0].name + ' is the top seller, but it is almost out at ' + DASH_DATA.lowStock[0].store + ' (' + DASH_DATA.lowStock[0].onHand + ' left).' },
          { feedback: nofb, followUps: ['Show low stock items'] })]);
    }

    // Low stock
    if (/low stock|out of stock|reorder|running out|run out|stock/.test(text)) {
      return out('Low stock', [envelope('lookup', { text: 'Items below their reorder level', asOf: now(), table: { columns: ['Product', 'On hand'] }, 
        rows: DASH_DATA.lowStock.map(function (s) { return { label: s.product, value: qty(s.onHand, s.uom) }; }),
        link: { label: 'Open stock', route: '/erp/inventory/stock' } }),
        envelope('text', { text: DASH_DATA.lowStock.map(function (s) { return s.product + ' reorders at ' + s.reorderLevel; }).join('; ') + '.' }, { feedback: nofb })]);
    }

    // Drafts / approvals
    if (/draft|pending|approv|waiting/.test(text)) {
      var r2 = GR_DATA.drafts.map(function (d) { return { label: d.id + ' · ' + d.vendor + ' (draft)', value: money(d.total) }; });
      if (manager) DASH_DATA.pendingApprovals.forEach(function (p) { r2.push({ label: p.display + ' · ' + p.vendor + ' (to approve)', value: money(p.total) }); });
      return out('Pending documents', [envelope('lookup', { text: 'Documents waiting for someone', asOf: now(), table: { columns: ['Document', 'Value'] }, rows: r2,
        link: { label: 'Open Goods Receipt', route: '/erp/inventory/goods-receipts/new' } })]);
    }

    // Bills / money owed
    if (/overdue|bill|owe|payable|payment/.test(text)) {
      if (!manager) return out('Vendor bills', [envelope('no_permission', { title: 'You can\'t see vendor bills',
        text: 'Your role doesn\'t include accounts payable. Ask a manager.', requiredPermission: 'accounting.payables.view' },
        { actions: [{ id: id('act'), action: 'ask_admin', style: 'secondary' }] })]);
      return out('Overdue bills', [envelope('lookup', { text: 'Overdue vendor bills', asOf: now(), table: { columns: ['Bill', 'Amount'] }, 
        rows: DASH_DATA.overdueBills.map(function (b) { return { label: b.id + ' · ' + b.vendor + ' (' + b.daysOverdue + ' days)', value: money(b.amount) }; }),
        link: { label: 'Open payables', route: '/erp/accounting/payables' } })]);
    }

    // Numbers don't match a report
    if (/(match|different|differ|same).*(report)|report.*(match|different|differ)/.test(text)) {
      return out('Dashboard vs report', [envelope('steps', {
        intro: 'When the dashboard and a report show different totals, check these first:',
        steps: [
          { text: 'Period: the dashboard uses ' + period + '. Set the report to the same dates.' },
          { text: 'Locations: the dashboard shows ' + where + '. Choose the same locations in the report.' },
          { text: 'Returns and Laybuy: Total Sales here includes Laybuy and subtracts returns. Check that the report does the same.' },
          { text: 'Offline registers: sales from a register that hasn\'t synced yet appear later.' }
        ]
      })]);
    }

    // What can you do
    if (/what can you do|what do you do|how can you help|capabilit/.test(text)) {
      return out('What Copilot can do', [envelope('text', {
        text: 'On the Dashboard I can tell you what needs attention, explain a figure or chart, compare sales with an earlier period, and look up top sellers, low stock and waiting documents. I can also take you to another screen.'
      }, { feedback: nofb, followUps: ['What needs my attention today?', 'Why are sales different from yesterday?', 'Top selling products this month'] })]);
    }
    return null;
  }

  function dashStepsFor(text, sd) {
    var period = ((sd || {}).period || {}).label || 'Today';
    if (/attention|what (should|do|can|shall) i|what now|what next|help|urgent|priorit/.test(text)) return ['Checking stock against reorder levels', 'Reading drafts and approvals', 'Putting the most urgent first'];
    if (/compare|vs|versus|than (yesterday|last)|why .*(down|up|low|high|different|drop)|how (are|did) we|sales (are )?(down|up)/.test(text)) return ['Reading Total Sales for ' + period, 'Comparing with the earlier period', 'Checking each location and category'];
    if (/top|best ?sell|popular|categor/.test(text)) return ['Reading sales for Current Month', 'Ranking'];
    if (/stock|reorder/.test(text)) return ['Checking stock against reorder levels'];
    return [];
  }

  function goodsReceiptReply(text, ctx, roleName) {
    var sd = ctx.screenData || {};
    var lines = sd.lines || [];
    var line = lines[0] || null;
    var totals = sd.totals || {};
    var missing = sd.missing || [];
    function out(title, list) { return { title: { en: title }, list: list }; }
    function d(iso) { return { kind: 'date', value: iso }; }
    var vendor = sd.vendor || GR_DATA.vendor.name;

    // Vague questions ("what should I do now?", "help", "I'm stuck"): answer from what is on the screen.
    if (/what (should|do|can|shall) i do|what now|what next|next step|^help\b|help me|i'?m stuck|stuck|what to do|^now what/.test(text) && text.split(/\s+/).length <= 6 &&
        !/price|rate|stock|\bpo\b|order|tax|batch|expir|vendor|supplier|pay|margin|return|damag|invoice|draft|discount|warehouse|round/.test(text)) {
      if (ctx.errorOnScreen || missing.length || roleName !== 'manager') return goodsReceiptReply('why can\'t i complete this receipt', ctx, roleName);
      return goodsReceiptReply('how do i complete this receipt', ctx, roleName);
    }

    // Why can't I complete / what does this error mean
    if (/can'?t (i )?complete|cannot complete|not complet|why .*complete|error|mean|blocked|won'?t (save|complete)/.test(text)) {
      if (roleName !== 'manager') {
        return out('Complete goods receipt', [envelope('no_permission', {
          title: 'You can\'t complete goods receipts',
          text: 'Your role can save this receipt as a draft, but completing it (which adds the stock) needs receiving permission. Save it as Draft and ask a manager to complete it.',
          requiredPermission: 'inventory.goods_receipt.complete'
        }, { actions: [{ id: id('act'), action: 'ask_admin', style: 'secondary' }] })]);
      }
      if (missing.length) {
        return out('Complete goods receipt', [envelope('steps', {
          intro: 'This receipt can\'t be completed yet because ' + (missing.length > 1 ? 'these fields are' : 'this field is') + ' empty: ' + missing.join(' and ') + '.',
          steps: missing.map(function (f) {
            return f === 'Vendor Invoice No'
              ? { text: 'Enter the Vendor Invoice No exactly as it is printed on the invoice from ' + vendor + '.', detail: 'It is used to match the supplier bill later, so the same number can\'t be used twice for this vendor.' }
              : { text: 'Choose the Date the goods arrived.', detail: 'Stock and cost are recorded on this date.' };
          }).concat([{ text: 'Press Complete. Stock is added to ' + (sd.warehouse || 'the warehouse') + ' straight away.' }]),
          source: 'Goods Receipt'
        })]);
      }
      var dupe = usedInvoice(sd.vendorInvoiceNo);
      if (dupe) {
        return out('Complete goods receipt', [envelope('text', {
          text: 'Vendor Invoice No ' + dupe.no + ' was already used on ' + dupe.receipt + ' from ' + vendor + '. Check the number on the supplier\'s invoice: if this is a new invoice, correct it; if it is the same delivery, don\'t receive it twice.'
        })]);
      }
      return out('Complete goods receipt', [envelope('text', {
        text: 'Nothing is blocking this receipt now: the Vendor Invoice No and Date are filled in. Press Complete to add the stock to ' + (sd.warehouse || 'the warehouse') + '.'
      })]);
    }

    // How do I complete / receive
    if (/how (do|can) i (complete|finish|receive|post)|complete (this|the) (receipt|grn)|receive (the )?goods|steps/.test(text)) {
      return out('Receive goods', [envelope('steps', {
        intro: 'To finish this goods receipt from ' + vendor + ':',
        steps: [
          { text: 'Check the Warehouse is where the goods arrived (now ' + (sd.warehouse || 'not set') + ').' },
          { text: 'Enter the Vendor Invoice No and the Date from the supplier\'s invoice.' },
          { text: 'Check each line against the delivery note: quantity, unit price and discount.' },
          { text: 'Press Complete. Use Draft instead if you need to finish it later.' }
        ],
        source: 'Goods Receipt'
      }, { followUps: ['Compare with the purchase order', 'Why can\'t I complete this receipt?'] })]);
    }

    // Has this vendor invoice number been used before?
    if (/invoice (no|number)|duplicate|used (this|the) invoice|invoice .*(before|already|twice)/.test(text)) {
      var no = sd.vendorInvoiceNo;
      if (!no) return out('Vendor invoice number', [envelope('text', {
        text: 'The Vendor Invoice No is still empty. Enter it as printed on the invoice from ' + vendor + ', and ask again: I\'ll check it against the ' + GR_DATA.usedInvoiceNos.length + ' invoice numbers already used for this vendor.'
      })]);
      var u = usedInvoice(no);
      return out('Vendor invoice number', [envelope('text', {
        text: u
          ? 'Yes: ' + u.no + ' was already used on ' + u.receipt + '. Check the supplier\'s invoice before you complete, so the same bill isn\'t received twice.'
          : 'No: ' + no + ' hasn\'t been used on any receipt from ' + vendor + ' yet.'
      })]);
    }

    // Low stock in general (not the product on this receipt)
    if (/\b(low (on )?stock|(items|products) (are )?(low|running out)|(what|which|anything).*(running out|below)|out of stock (items|products))\b/.test(text) && !/\b(this|it)\b/.test(text)) {
      var own = GR_DATA.stock.reduce(function (a, s) { return a + s.onHand; }, 0);
      var low = DASH_DATA.lowStock.map(function (s) { return { label: s.product + ' · ' + s.store, value: qty(s.onHand, s.uom) }; });
      if (own < GR_DATA.product.reorderLevel) low.push({ label: GR_DATA.product.name + ' · All warehouses', value: qty(own, GR_DATA.product.uom) });
      return out('Low stock', [envelope('lookup', { text: 'Items below their reorder level', asOf: now(), table: { columns: ['Product', 'On hand'] }, rows: low,
        link: { label: 'Open stock', route: '/erp/inventory/stock' } })]);
    }

    // Stock on hand
    if (/\bstock\b|on hand|in hand|how many (do we|have we|are)|reorder|run(ning)? out/.test(text)) {
      var p = GR_DATA.product;
      var here = sd.warehouse || GR_DATA.warehouses[0];
      var rows = GR_DATA.stock.map(function (s) { return { label: s.warehouse, value: qty(s.onHand, p.uom) }; });
      var hereNow = (GR_DATA.stock.filter(function (s) { return s.warehouse === here; })[0] || { onHand: 0 }).onHand;
      var total = GR_DATA.stock.reduce(function (a, s) { return a + s.onHand; }, 0);
      var incoming = line ? line.qty : 0;
      rows.push({ label: 'After this receipt (' + here + ')', value: qty(hereNow + incoming, p.uom) });
      rows.push({ label: 'Reorder level', value: qty(p.reorderLevel, p.uom) });
      return out('Stock on hand', [envelope('lookup', {
        text: 'Stock of ' + p.name + ':',
        record: { type: 'Product', id: p.id, display: p.name, code: p.code },
        asOf: now(), rows: rows,
        link: { label: 'Open stock', route: '/erp/inventory/stock/' + p.id }
      }), envelope('text', {
        text: 'You have ' + total + ' across all warehouses, which is ' + (total < p.reorderLevel ? 'below' : 'above') + ' the reorder level of ' + p.reorderLevel + '. At about ' + p.avgDailySales + ' a day, this receipt brings it to roughly ' + Math.round((total + incoming) / p.avgDailySales) + ' days of sales.'
      }, { feedback: { enabled: false, value: null }, followUps: ['What margin will I make?', 'Show open purchase orders'] })]);
    }

    // Is another vendor cheaper?
    if (/cheap|other (vendors?|suppliers?)|best (price|rate|deal)|better (price|rate|deal|offer)|lower (price|rate)|\brates?\b|compare (vendors|suppliers|prices|rates)|vendor prices|\bquotes?\b|lowest price/.test(text)) {
      var vp = GR_DATA.vendorPrices.slice().sort(function (a, b) { return a.unitPrice - b.unitPrice; });
      var best = vp[0];
      return out('Vendor prices', [envelope('lookup', {
        text: 'Unit price (tax excl.) of ' + GR_DATA.product.name + ' by vendor, lowest first',
        table: { columns: ['Vendor · Source', 'Unit price'], ranked: true },
        asOf: now(),
        rows: vp.map(function (r) { return { label: r.vendor + ' · ' + r.source, value: money(r.unitPrice) }; }),
        link: { label: 'Open vendor price list', route: '/erp/purchase/vendor-prices/' + GR_DATA.product.id }
      }), envelope('text', {
        text: best.vendor === vendor
          ? vendor + ' is the cheapest for this product.'
          : best.vendor + ' quoted a lower unit price' + (best.minQty ? ', but only for orders of ' + best.minQty + ' or more' : '') + '. This receipt follows ' + GR_DATA.openPurchaseOrders[0].display + ', so the price here should match that order.'
      }, { feedback: { enabled: false, value: null } })]);
    }

    // Margin at this cost
    if (/margin|profit|mark.?up|selling price|sell(ing)? (it )?for/.test(text)) {
      var pr = GR_DATA.product;
      var cost = line ? line.price : GR_DATA.priceHistory[0].unitPrice;
      var lastCost = GR_DATA.priceHistory[0].unitPrice;
      return out('Margin', [envelope('lookup', {
        text: 'Margin on ' + pr.name + ' at this cost (both prices tax excl.):',
        record: { type: 'Product', id: pr.id, display: pr.name, code: pr.code },
        asOf: now(),
        rows: [
          { label: 'Selling price', value: money(pr.sellPrice) },
          { label: 'Cost on this receipt', value: money(cost) },
          { label: 'Margin now', value: { kind: 'percent', value: (pr.sellPrice - cost) / pr.sellPrice } },
          { label: 'Margin at last cost (' + GR_DATA.priceHistory[0].receipt + ')', value: { kind: 'percent', value: (pr.sellPrice - lastCost) / pr.sellPrice } }
        ],
        link: { label: 'Open product', route: '/erp/products/' + pr.id }
      })]);
    }

    // Vendor delivery record
    if (/on.?time|\blate\b|lead time|reliab|deliver(y|ies) (record|performance|history)|how (good|reliable)/.test(text)) {
      var dl = GR_DATA.delivery;
      return out('Delivery record', [envelope('lookup', {
        text: 'Deliveries from ' + vendor + ' (last ' + dl.receipts + '):',
        record: { type: 'Vendor', id: GR_DATA.vendor.id, display: GR_DATA.vendor.name, code: GR_DATA.vendor.priceList },
        asOf: now(),
        rows: [
          { label: 'On time', value: { kind: 'text', value: dl.onTime + ' of ' + dl.receipts } },
          { label: 'Average lead time', value: { kind: 'text', value: dl.avgLeadDays + ' days' } },
          { label: 'Short deliveries', value: { kind: 'text', value: dl.shortDeliveries + ' (' + dl.lastShort.receipt + ', ' + dl.lastShort.short + ' short)' } }
        ]
      })]);
    }

    // Return damaged / expired goods to the vendor
    if (/\breturn|damaged|broken|expired goods|\brtv\b|credit note|send back/.test(text)) {
      var rt = GR_DATA.vendorReturns;
      return out('Return to vendor', [envelope('steps', {
        intro: 'Don\'t receive damaged items on this receipt. To handle them:',
        steps: [
          { text: 'Lower the quantity on the line to what arrived in good condition.' },
          { text: 'Complete this receipt.' },
          { text: 'If damaged stock was already received, create a Return to Vendor from the completed receipt.', detail: 'The vendor then sends a credit note, which reduces what you owe them.' }
        ],
        source: 'Goods Receipt'
      }), envelope('lookup', {
        text: 'Earlier returns to ' + vendor,
        table: { columns: ['Return', 'Value'] },
        asOf: now(),
        rows: rt.map(function (r) { return { label: r.id + ' · ' + r.reason + ' · ' + r.status, value: money(r.value) }; }),
        link: { label: 'Open vendor returns', route: '/erp/purchase/returns?vendor=' + GR_DATA.vendor.id }
      })]);
    }

    // Open purchase orders for this vendor
    if (/open (purchase )?orders|pending (purchase )?orders|other (po|orders)|all (open )?(pos?|purchase orders)/.test(text)) {
      return out('Open purchase orders', [envelope('lookup', {
        text: 'Open purchase orders with ' + GR_DATA.vendor.name,
        table: { columns: ['Order', 'Still to receive'] },
        asOf: now(),
        rows: GR_DATA.openPurchaseOrders.map(function (o) { return { label: o.display + ' · ' + o.product, value: qty(o.ordered - o.received, o.uom) }; }),
        link: { label: 'Open purchase orders', route: '/erp/purchase/orders?vendor=' + GR_DATA.vendor.id }
      })]);
    }

    // When is this bill due?
    if (/due date|when (is|do we|should we|will we|must we) .*pay|pay(ment)? (for|of) this|payment terms/.test(text)) {
      var terms = GR_DATA.vendor.paymentTermsDays;
      if (!sd.date) return out('Payment due', [envelope('text', {
        text: 'Payment to ' + vendor + ' is due ' + terms + ' days after the receipt date. Enter the Date on this receipt and ask again for the exact day.'
      })]);
      return out('Payment due', [envelope('lookup', {
        text: 'Payment for this receipt:',
        asOf: now(),
        rows: [
          { label: 'Amount', value: money(totals.grand || 0) },
          { label: 'Payment terms', value: { kind: 'text', value: terms + ' days' } },
          { label: 'Due on', value: d(addDays(sd.date, terms)) }
        ]
      })]);
    }

    // Compare with the purchase order
    if (/purchase order|\bpo\b|ordered|compare|mismatch|over.?receiv|short/.test(text)) {
      var po = GR_DATA.openPurchaseOrders[0];
      var got = line ? line.qty : 0;
      var diff = got - po.ordered;
      var msgs = [envelope('lookup', {
        text: po.display + ' from ' + GR_DATA.vendor.name + ' vs this receipt (' + po.product + '):',
        record: { type: 'PurchaseOrder', id: po.id, display: po.display, code: GR_DATA.vendor.name },
        asOf: now(),
        rows: [
          { label: 'Ordered', value: qty(po.ordered, po.uom) },
          { label: 'On this receipt', value: qty(got, line ? line.uom : po.uom) },
          { label: diff > 0 ? 'Over' : diff < 0 ? 'Short' : 'Difference', value: qty(Math.abs(diff), po.uom) },
          { label: 'PO unit price', value: money(po.unitPrice) },
          { label: 'Ordered on', value: d(po.date) }
        ],
        link: { label: 'Open ' + po.display, route: '/erp/purchase/orders/' + po.id }
      })];
      if (diff !== 0) msgs.push(envelope('text', {
        text: diff > 0
          ? 'You are receiving ' + diff + ' more than ordered (' + (Math.round(diff / po.ordered * 1000) / 10) + '% over). ' + (diff / po.ordered > GR_DATA.overReceiptTolerance
              ? 'That is above the ' + (GR_DATA.overReceiptTolerance * 100) + '% over-receipt limit, so Complete will ask a manager to approve it. '
              : 'That is within the ' + (GR_DATA.overReceiptTolerance * 100) + '% over-receipt limit, so no approval is needed. ') + 'If the extra items were not delivered, change the quantity to ' + po.ordered + '.'
          : 'You are receiving ' + Math.abs(diff) + ' fewer than ordered. The rest stays open on ' + po.display + ' for a later delivery.'
      }, { feedback: { enabled: false, value: null } }));
      return out('Compare with PO', msgs);
    }

    // Last / previous purchase price
    if (/last (purchase )?price|previous price|price history|purchase price|cost (went|change)|was it cheaper/.test(text)) {
      var h = GR_DATA.priceHistory;
      var cur = line ? line.price : 0;
      var avg = h.reduce(function (a, b) { return a + b.unitPrice; }, 0) / h.length;
      return out('Purchase price', [envelope('lookup', {
        text: 'Purchase price of ' + (line ? line.name : 'this product') + ' from ' + GR_DATA.vendor.name + ':',
        asOf: now(),
        rows: [
          { label: 'This receipt', value: money(cur) },
          { label: 'Last price (' + h[0].receipt + ')', value: money(h[0].unitPrice) },
          { label: 'Last received', value: d(h[0].date) },
          { label: 'Average of last ' + h.length, value: money(Math.round(avg * 100) / 100) }
        ],
        link: { label: 'Open price history', route: '/erp/purchase/price-history/PRD-20311' }
      }, { followUps: ['Is another vendor cheaper?', 'What margin will I make?'] })]);
    }

    // Tax on this receipt (no rates assumed: they come from the tenant's tax setup)
    if (/\btax\b|\bvat\b|\bgst\b/.test(text)) {
      return out('Tax on this receipt', [envelope('lookup', {
        text: 'Tax on this receipt:',
        asOf: now(),
        rows: [
          { label: 'Total (tax excl.)', value: money(totals.net || 0) },
          { label: 'Tax', value: money(totals.tax || 0) },
          { label: 'Tax category', value: { kind: 'reference', id: 'TAXCAT-STD', display: 'Standard' } },
          { label: 'Grand total', value: money(totals.grand || 0) }
        ]
      }), envelope('text', {
        text: 'The tax is worked out from each product\'s tax category and your organisation\'s tax setup, not typed on this screen. If it looks wrong, check the product\'s tax category or ask whoever manages tax settings.'
      }, { feedback: { enabled: false, value: null } })]);
    }

    // Supplier / vendor balance
    if (/\bowe|balance|outstanding|overdue|payable|(vendor|supplier)('?s)? (account|dues?)|how much .*(vendor|supplier)/.test(text)) {
      if (roleName !== 'manager') {
        return out('Supplier balance', [envelope('no_permission', {
          title: 'No access to supplier accounts',
          text: 'Ask your admin for access to Accounts payable.',
          requiredPermission: 'finance.payables.view'
        }, { actions: [{ id: id('act'), action: 'ask_admin', style: 'secondary' }] })]);
      }
      var v = GR_DATA.vendor;
      return out('Supplier balance', [envelope('lookup', {
        text: 'Account with ' + v.name + ':',
        record: { type: 'Vendor', id: v.id, display: v.name, code: v.priceList },
        asOf: now(),
        rows: [
          { label: 'Not yet due', value: money(v.notYetDue) },
          { label: 'Overdue', value: money(v.overdue) },
          { label: 'Total owed', value: money(v.openBalance) },
          { label: 'Payment terms', value: { kind: 'text', value: v.paymentTermsDays + ' days' } }
        ],
        link: { label: 'Open vendor', route: '/erp/purchase/vendors/' + v.id }
      })]);
    }

    // Recent receipts
    if (/recent|previous|last (few )?(receipts|grn)|history|earlier receipts/.test(text)) {
      return out('Recent receipts', [envelope('lookup', {
        text: 'Latest goods receipts',
        table: { columns: ['Receipt', 'Total'] },
        asOf: now(),
        rows: GR_DATA.recentReceipts.map(function (r) {
          return { label: r.id + ' · ' + r.vendor + ' · ' + r.status, value: money(r.total) };
        }),
        link: { label: 'Open all goods receipts', route: '/erp/inventory/goods-receipts' }
      })]);
    }

    // Retrieve drafts
    if (/retrieve|draft/.test(text)) {
      return out('Draft receipts', [envelope('lookup', {
        text: 'Draft is saved without adding stock. Retrieve opens a saved draft. You have ' + GR_DATA.drafts.length + ' drafts',
        table: { columns: ['Draft', 'Total'] },
        asOf: now(),
        rows: GR_DATA.drafts.map(function (r) { return { label: r.id + ' · ' + r.vendor, value: money(r.total) }; })
      })]);
    }

    // Batch / lot / expiry
    if (/batch|lot|expir|serial/.test(text)) {
      return out('Batch and expiry', [envelope('steps', {
        intro: 'To add batch and expiry details to a line:',
        steps: [
          { text: 'On the line, press the grid button next to the bin.' },
          { text: 'Enter the batch (lot) number and expiry date from the packaging.', detail: 'If the delivery has more than one batch, add a row for each and split the quantity.' },
          { text: 'Save. The batch is kept with the stock, so expiring stock can be found later.' }
        ],
        outro: 'If the button is greyed out, the product is not set up to track batches.',
        source: 'Goods Receipt'
      })]);
    }

    // Round off / discount on total
    if (/round/.test(text)) {
      return out('Round off', [envelope('text', {
        text: 'Round Off rounds the Grand Total using your organisation\'s rounding rule and records the small difference as a rounding adjustment. Use it when the supplier\'s invoice total is rounded, so the two match.'
      })]);
    }
    if (/discount/.test(text)) {
      return out('Discount on total', [envelope('steps', {
        intro: 'To apply a discount the supplier gave on the whole invoice:',
        steps: [
          { text: 'Press Discount on Total at the bottom.' },
          { text: 'Enter it as a percentage or an amount.' },
          { text: 'Check the Grand Total matches the supplier\'s invoice, then Complete.' }
        ],
        outro: 'For a discount on one product only, use the Discount % column on that line.'
      })]);
    }

    // Warehouse
    if (/warehouse|wrong (store|location)|location/.test(text)) {
      return out('Warehouse', [envelope('steps', {
        intro: 'Stock is added to the Warehouse chosen at the top (now ' + (sd.warehouse || 'not set') + '). To change it:',
        steps: [
          { text: 'Open the Warehouse list and choose where the goods actually arrived.' },
          { text: 'Check the lines again: prices from the price list don\'t change, but available batches can.' }
        ],
        outro: 'After Complete, moving stock needs a stock transfer instead.'
      })]);
    }

    // Summary of what is on screen
    if (/summar|what('?s| is) (on )?this|this receipt|overview|total/.test(text)) {
      return out('This receipt', [envelope('lookup', {
        text: 'Goods receipt from ' + vendor + ' (not completed yet):',
        asOf: now(),
        rows: [
          { label: 'Warehouse', value: { kind: 'text', value: sd.warehouse || 'Not set' } },
          { label: 'Lines', value: { kind: 'text', value: String(lines.length) } },
          { label: 'Total quantity', value: qty(totals.qty || 0, line ? line.uom : 'Each') },
          { label: 'Tax', value: money(totals.tax || 0) },
          { label: 'Grand total', value: money(totals.grand || 0) },
          { label: 'Still needed', value: { kind: 'text', value: missing.length ? missing.join(', ') : 'Nothing' } }
        ]
      }, { followUps: ['How much stock do we have?', 'Is this vendor reliable?', 'When is payment due?'] })]);
    }
    return null;
  }

  // Progress steps for the Goods Receipt answers (what the backend reads before answering).
  function grStepsFor(text, sd) {
    var v = sd.vendor || GR_DATA.vendor.name;
    if (/invoice (no|number)|duplicate|invoice .*(before|already|twice)/.test(text)) return ['Reading the Vendor Invoice No', 'Checking ' + GR_DATA.usedInvoiceNos.length + ' invoice numbers used for ' + v];
    if (/\bstock\b|on hand|in hand|reorder|run(ning)? out/.test(text)) return ['Finding ' + GR_DATA.product.name, 'Checking stock in ' + GR_DATA.stock.length + ' warehouses', 'Building the answer'];
    if (/cheap|other (vendors?|suppliers?)|best (price|rate|deal)|better (price|rate|deal|offer)|lower (price|rate)|\brates?\b|compare (vendors|suppliers|prices|rates)|vendor prices|\bquotes?\b|lowest price/.test(text)) return ['Reading vendor prices and quotes', 'Comparing ' + GR_DATA.vendorPrices.length + ' vendors'];
    if (/margin|profit|mark.?up|selling price/.test(text)) return ['Reading the selling price', 'Working out the margin'];
    if (/on.?time|\blate\b|lead time|reliab|deliver/.test(text)) return ['Reading the last ' + GR_DATA.delivery.receipts + ' receipts from ' + v];
    if (/\breturn|damaged|broken|\brtv\b|credit note|send back/.test(text)) return ['Searching Help: Return to Vendor', 'Reading earlier returns to ' + v, 'Writing the steps'];
    if (/purchase order|\bpo\b|ordered|compare|open orders/.test(text)) return ['Reading open purchase orders for ' + v, 'Comparing with this receipt'];
    if (/due|pay/.test(text)) return ['Reading payment terms for ' + v];
    if (/can'?t|cannot|error|mean|blocked|what (should|do|can|shall) i do|what now|what next|stuck|help/.test(text)) return ['Reading the error on screen', 'Checking the receipt fields', 'Checking your role permissions'];
    return [];
  }

  // ---------------------------------------------------------------------------
  // Spoken-style questions (the way people ask out loud, e.g. in Talk mode):
  // "how much did we sell today", "give me a summary", "how's Kannur doing", "who is the vendor",
  // "what time is it". Figures come from context.screenData (what is on screen); amounts are typed
  // values so the front end formats them in the tenant currency. Returns { title, list } or null.
  // ---------------------------------------------------------------------------
  function voiceAnswers(text, ctx, roleName) {
    var nofb = { enabled: false, value: null };
    function out(title, list) { return { title: { en: title }, list: list }; }
    function change(a, b) { return b ? (a - b) / b : 0; }
    function pctWord(x) { return Math.round(Math.abs(x) * 100) + '%'; }
    var sd = ctx.screenData || {};

    // ---------- any screen: time and date ----------
    if (/^(what'?s? (is )?the time|what time is it|time now|current time|tell me the time)\??$/.test(text) ||
        /^(what'?s? (is )?(the |today'?s )?date( today)?|what day is (it|today)|today'?s date)\??$/.test(text)) {
      return out('Date and time', [envelope('lookup', { text: 'Right now', rows: [{ label: 'Date and time', value: { kind: 'dateTime', value: now() } }] }, { feedback: nofb })]);
    }

    // ---------- Dashboard ----------
    if (ctx.screenId === 'erp.home.dashboard') {
      var k = sd.kpis || {}, pk = (sd.previous || {}).kpis || {}, prevLabel = ((sd.previous || {}).label || 'before').replace(/^Y/, 'y');
      var period = (sd.period || {}).label || 'Today', where = sd.location || 'all locations';
      var stores = sd.byStore || [];
      var named = (sd.locations || []).filter(function (l) { return text.indexOf(l.toLowerCase()) !== -1 || text.indexOf(l.toLowerCase().split(' ').pop()) !== -1; })[0];

      // a summary, read out in one go
      if (/summar|brief me|briefing|overview|read (me )?(the )?(numbers|figures|dashboard)|how (are|is) (we|business|the business|the store|things) doing|how'?s business|how are things|status update|quick update|daily update/.test(text)) {
        var ch = change(k.totalSales, pk.totalSales);
        var top = (sd.topProducts || [])[0];
        var rows = [
          { label: 'Total Sales', value: money(k.totalSales || 0) },
          { label: 'Compared with ' + prevLabel, value: { kind: 'percent', value: ch } },
          { label: 'New Customers', value: qty(k.newCustomers || 0) },
          { label: 'Unique Products Sold', value: qty(k.uniqueProducts || 0) }
        ];
        if (k.peakHour) rows.push({ label: 'Peak hour', value: { kind: 'text', value: k.peakHour } });
        if (top) rows.push({ label: 'Top seller (' + (sd.chartsPeriod || 'this month') + ')', value: { kind: 'text', value: top.name } });
        // same list as "what needs my attention"
        var att = dashboardReply('what needs my attention today', ctx, roleName);
        var attSteps = att && att.list.filter(function (m) { return m.type === 'steps'; })[0];
        var attention = attSteps ? attSteps.content.steps.length : 0;
        return out('Summary', [
          envelope('lookup', { text: 'Summary', subtitle: period + ' · ' + where, asOf: now(), rows: rows }),
          envelope('text', { text: !k.totalSales ? 'No sales are recorded yet for this period.'
            : 'Sales are ' + (ch < 0 ? 'down ' : 'up ') + pctWord(ch) + ' on ' + prevLabel + '. ' + attention + ' things need attention, including low stock on ' + DASH_DATA.lowStock[0].product + '.' },
            { feedback: nofb, followUps: ['What needs my attention today?', 'Why are sales different from ' + prevLabel + '?'] })
        ]);
      }

      // compare locations: "which store is doing better"
      if (/(which|what) (store|location|branch|shop)s? .*(better|best|more|most|worse|worst|top|leading|ahead)|compare (the |our )?(stores|locations|branches)|(store|location|branch) (comparison|ranking)/.test(text)) {
        if (!stores.length) {
          return out('Locations', [envelope('text', { text: 'The Dashboard is showing ' + (sd.location || 'one location') + ' only. Choose "No Locations Selected" at the top to compare locations.' }, { feedback: nofb })]);
        }
        var ranked = stores.slice().sort(function (a, b) { return b.totalSales - a.totalSales; });
        var best = ranked[0], growth = stores.slice().sort(function (a, b) { return change(b.totalSales, b.previous) - change(a.totalSales, a.previous); })[0];
        return out('Locations', [
          envelope('lookup', { text: 'Total Sales by location', subtitle: period, asOf: now(), table: { columns: ['Location', 'Total Sales'], ranked: true },
            rows: ranked.map(function (x) { return { label: x.store, value: money(x.totalSales) }; }) }),
          envelope('text', { text: best.store + ' has the most sales. ' + (growth.store === best.store ? 'It is also doing best against ' + prevLabel + '.'
            : growth.store + ' is doing better against ' + prevLabel + ' (' + (change(growth.totalSales, growth.previous) < 0 ? 'down ' : 'up ') + pctWord(change(growth.totalSales, growth.previous)) + ', while ' + best.store + ' is ' + (change(best.totalSales, best.previous) < 0 ? 'down ' : 'up ') + pctWord(change(best.totalSales, best.previous)) + ').') },
            { feedback: nofb, followUps: ['How\'s ' + growth.store.split(' ').pop() + ' doing?', 'Why are sales different from ' + prevLabel + '?'] })
        ]);
      }

      // one location: "how's Kannur doing", "sales at Calicut"
      if (named && /doing|sales|sell|sold|perform|how'?s|how is|how are|total/.test(text)) {
        var st = stores.filter(function (x) { return x.store === named; })[0];
        if (!st) {
          return out(named, [envelope('text', { text: sd.location
            ? 'The Dashboard is showing ' + sd.location + ' only. Choose "No Locations Selected" at the top to compare it with ' + named + '.'
            : 'I don\'t have a separate figure for ' + named + ' for this period.' }, { feedback: nofb })]);
        }
        var sc = change(st.totalSales, st.previous);
        return out(named, [
          envelope('lookup', { text: named, subtitle: period + ' compared with ' + prevLabel, asOf: now(), rows: [
            { label: 'Total Sales', value: money(st.totalSales) },
            { label: prevLabel.charAt(0).toUpperCase() + prevLabel.slice(1), value: money(st.previous) },
            { label: 'Change', value: { kind: 'percent', value: sc } }
          ] }),
          envelope('text', { text: Math.abs(sc) < 0.02 ? named + ' is about the same as ' + prevLabel + '.'
            : named + ' is ' + (sc < 0 ? 'down ' : 'up ') + pctWord(sc) + ' on ' + prevLabel + '.' + (sc < -0.1 && named === DASH_DATA.categoryMove.store ? ' Mostly ' + DASH_DATA.categoryMove.category + ': ' + DASH_DATA.categoryMove.cause + '.' : '') }, { feedback: nofb })
        ]);
      }

      // total sales: "how much did we sell", "today's total", "revenue"
      if (/how much (did|have) we (sell|sold|make|made|take|taken)|how much (money )?(did|have) we (make|made)|(today'?s|the|our) (total|sales|takings|revenue)|^total( sales)?\??$|what (are|were) (the |our )?sales|revenue|takings|turnover|sales so far/.test(text) &&
          !/mean|definition|what is total|why|compare|differ/.test(text)) {
        var c2 = change(k.totalSales, pk.totalSales);
        return out('Total Sales', [
          envelope('lookup', { text: 'Total Sales', subtitle: period + ' · ' + where, asOf: now(), rows: [
            { label: 'Total Sales', value: money(k.totalSales || 0) },
            { label: prevLabel.charAt(0).toUpperCase() + prevLabel.slice(1), value: money(pk.totalSales || 0) },
            { label: 'Change', value: { kind: 'percent', value: c2 } }
          ] }),
          envelope('text', { text: !k.totalSales ? 'No sales yet for this period.' : 'That\'s ' + pctWord(c2) + (c2 < 0 ? ' less' : ' more') + ' than ' + prevLabel + '.' },
            { feedback: nofb, followUps: c2 < 0 ? ['Why are sales different from ' + prevLabel + '?'] : [] })
        ]);
      }

      // customers and products
      if (/how many (new )?customers|customers (today|so far|this)|new customers\??$|how many (unique )?products|products (sold|did we sell)/.test(text) && !/mean|definition/.test(text)) {
        return out('Customers', [envelope('lookup', { text: 'Customers and products', subtitle: period + ' · ' + where, asOf: now(), rows: [
          { label: 'New Customers', value: qty(k.newCustomers || 0) },
          { label: 'Unique Products Sold', value: qty(k.uniqueProducts || 0) },
          { label: 'New Customers, ' + prevLabel, value: qty(pk.newCustomers || 0) }
        ] })]);
      }

      // peak hour
      if (/(peak|busiest|best) (hour|time)|when (were|was) (we|it|the store) (busiest|busy)|busiest/.test(text) && !/mean|definition/.test(text)) {
        if (!k.peakHour) return out('Peak hour', [envelope('text', { text: 'There\'s no peak hour yet: no sales are recorded for this period.' }, { feedback: nofb })]);
        return out('Peak hour', [envelope('lookup', { text: 'Peak hour', subtitle: period + ' · ' + where, asOf: now(), rows: [
          { label: 'Busiest hour', value: { kind: 'text', value: k.peakHour } },
          { label: 'Sales in that hour', value: money(k.peakHourSales || 0) },
          { label: 'Busiest hour, ' + prevLabel, value: { kind: 'text', value: pk.peakHour || '–' } }
        ] })]);
      }

      // returns / laybuy amounts (not "how do I do a return")
      if (/(how much|how many|amount|value|total|what).*(returns?|refunds?|laybuy|lay-by)|(returns?|refunds?|laybuy) (today|so far|this)|how are (returns|laybuys?)/.test(text) && !/how (do|can|to) i|mean|what is a/.test(text)) {
        var sbt = sd.salesByType || {};
        return out('Sales by type', [envelope('lookup', { text: 'Sales by type', subtitle: period + ' · ' + where, asOf: now(), rows: [
          { label: 'Sales', value: money(sbt.sales || 0) },
          { label: 'Laybuy', value: money(sbt.laybuy || 0) },
          { label: 'Returns', value: money(sbt.returns || 0) }
        ] })]);
      }
      return null;
    }

    // ---------- Goods Receipt ----------
    if (ctx.screenId === 'erp.inventory.goods-receipt') {
      var lines = sd.lines || [], miss = sd.missing || [];
      if (/(who|which) (is )?(the )?(vendor|supplier)|vendor'?s? name|from which (vendor|supplier)|who (is it|are we receiving) from/.test(text)) {
        return out('Vendor', [envelope('text', { text: 'This receipt is from ' + (sd.vendor || 'the vendor shown at the top') + ', going into ' + (sd.warehouse || 'the warehouse chosen at the top') + '.' },
          { feedback: nofb, followUps: ['Is another vendor cheaper?', 'How reliable is this vendor?'] })]);
      }
      if (/how many (items|lines|products|units|pieces|cases|boxes)|number of (items|lines)|item count|how many things/.test(text)) {
        var tq = lines.reduce(function (a, l) { return a + (+l.qty || 0); }, 0);
        return out('Items', [envelope('lookup', { text: 'Items on this receipt', asOf: now(), rows: [
          { label: 'Lines', value: qty(lines.length) },
          { label: 'Total quantity', value: qty(tq, lines.length === 1 ? lines[0].uom : null) }
        ] })]);
      }
      if (/what('?s| is) (missing|left|needed|required)|anything missing|what do i (still )?need|what else (do i need|is needed)|is it (ready|complete)|can i (complete|post|finish)( it| this)?\??$|ready to (complete|post)/.test(text)) {
        return out('What is missing', [envelope('text', { text: miss.length
          ? 'Before you can complete it, fill in ' + (miss.length === 1 ? miss[0] : miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1]) + '. Everything else looks ready.'
          : 'Nothing is missing. You can complete the receipt when you are ready.' }, { feedback: nofb })]);
      }
      return null;
    }

    // ---------- POS ----------
    if (ctx.app === 'POS' && /summar|brief me|overview|how (are|is) (we|business|my shift|the shift) doing|how'?s (business|my shift)|status update/.test(text)) {
      return { rewrite: 'sales today' };
    }
    return null;
  }

  // ---------- voice navigation and Goods Receipt entry (demo) ----------
  // Spoken "open …" / "go to …" / "go back". Null = not a navigation request.
  // The real backend must also check that the user may open the screen.
  var SCREENS = [
    { re: /^(dash ?board|home|home ?page|home screen)$/, id: 'erp.home.dashboard', title: 'Dashboard', icon: 'home', route: '/erp/home' },
    { re: /^(goods? receipts?|goods? received?|receive goods|receiving|grn|new (goods )?receipt|purchases?)$/, id: 'erp.inventory.goods-receipt', title: 'Goods Receipt', icon: 'receipt', route: '/erp/inventory/goods-receipts/new' },
    { re: /^(pos|p o s|point of sales?|sell|selling|sell screen|sales? screen|checkout|billing|(cash )?register|till|pos (system|register|till))$/, id: 'pos.sell', title: 'Point of Sale', icon: 'pos', route: '/pos/sell' }
  ];
  function politeOff(text) {
    var x = text.replace(/[.!?,]+$/g, '').trim(), y;
    do { y = x; x = x.replace(/^(please|okay|ok|hey posi|posi|now|and|then|also|can you|could you|i want to|let'?s),?\s+/, '').replace(/\s+(please|now)$/, ''); } while (x !== y);
    return x;
  }
  // "I need to go to the POS", "can I open the dashboard" -> "go to the pos", "open the dashboard"
  function navLead(text) {
    var x = politeOff(text), y;
    do { y = x; x = politeOff(x.replace(/^(i (need|have|would like|wish) to|i'?d like to|i wanna|can i|may i|could i|will you|would you|just|directly|kindly|help me( to)?|for me)\s+/, '').replace(/\s+(for me|directly|again|instead)$/, '')); } while (x !== y);
    return x;
  }
  function voiceNavigate(req, text, ctx) {
    function say(x) { return [envelope('text', { text: x }, { feedback: { enabled: false, value: null } })]; }
    var x = navLead(text), target = null;
    var how = x.match(/^(?:how (?:do|can|to)(?: i| we)?|where (?:is|do i find)) (?:open |go to |get to |find )?(?:the )?(.+)$/);
    how = how && !/register|till|checkout|billing|sell/.test(how[1]) && SCREENS.filter(function (s) { return s.re.test(how[1]) || s.re.test(how[1].replace(/ screen$/, '')); })[0];
    if (how) return how.route === ctx.route ? openScreen(how, ctx) : say('Just say or type "open ' + how.title + '" and I\'ll open it for you.');
    var po = x.match(/^(?:open|show(?: me)?|go to|take me to)\s+(?:the )?(?:po|purchase order)\s*(?:number |no\.? ?|#|-)?\s*(\d+)$/);
    if (po) return openScreen({ title: 'Purchase Order ' + po[1], icon: 'order', route: '/erp/purchase/orders/PO-' + po[1] }, ctx);
    if (/^(go|take me|move) back$|^(previous|last) (screen|page)$|^go to (the )?(previous|last) (screen|page)$/.test(x)) {
      target = req.previousScreen;
      if (!target) return say('There is no earlier screen to go back to. You can say open Dashboard, open Goods Receipt, or open POS.');
      target = SCREENS.filter(function (s) { return s.route === target.route; })[0] || target;
    } else {
      var m = x.match(/^(?:(?:go|get|return)(?: back)? (?:in)?to|go|open(?: up)?|launch|load|(?:take|bring|get) me(?: back)? to|navigate(?: me)? to|switch(?: me)?(?: over)? to|move(?: me)? to|jump to|bring up|show(?: me)?)\s+(?:the |my |a )?(.+?)(?: page| module| window)?$/);
      if (!m) return null;
      var want = m[1];
      target = SCREENS.filter(function (s) { return s.re.test(want) || s.re.test(want.replace(/ screen$/, '')); })[0];
      if (!target) {
        if (/^sales?$/.test(want)) return say('Do you mean the Sell screen or a sales report? Say open POS for the Sell screen. Reports are not part of this demo.');
        if (!/^show/.test(x) && /^(reports?|products?|customers?|settings?|purchase orders?|stock|inventory|accounting|vendors?|suppliers?|promotions?|sales history|sales reports?)( screen)?$/.test(want)) {
          return say('That screen is not part of this demo. I can open Dashboard, Goods Receipt or POS.');
        }
        return null;
      }
    }
    return openScreen(target, ctx);
  }
  // The one way Copilot opens a screen: the "Opening …" card, then the screen. No button.
  function openScreen(target, ctx) {
    if (target.route === ctx.route) return [envelope('text', { text: 'You are already on ' + target.title + '.' }, { feedback: { enabled: false, value: null } })];
    var link = { label: 'Open ' + target.title, route: target.route };
    // Work the screen keeps while the user is away: go, and say it is safe. Work it can't keep: leaving needs a tap.
    var screen = { title: target.title, icon: target.icon || null }, quiet = { feedback: { enabled: false, value: null } };
    if (ctx.unsavedChanges && ctx.workKept) return [envelope('navigate', { link: link, autoNavigate: true, screen: screen,
      note: 'Your ' + (ctx.screenId === 'erp.inventory.goods-receipt' ? 'receipt' : ctx.screenId === 'pos.sell' ? 'cart' : 'work') + ' is kept. Say "go back" to continue.',
      text: 'Opening ' + target.title + '. Your ' + (ctx.screenId === 'erp.inventory.goods-receipt' ? 'receipt' : ctx.screenId === 'pos.sell' ? 'cart' : 'work') + ' is kept. Say go back to continue.' }, quiet)];
    if (ctx.unsavedChanges) return [envelope('navigate', { link: link, autoNavigate: false,
      text: 'You have unsaved changes on ' + (ctx.screenTitle || 'this screen') + '. To save them first, close Copilot and tap Draft. Or tap Open ' + target.title + ' to leave without saving.' })];
    return [envelope('navigate', { text: 'Opening ' + target.title + '.', link: link, autoNavigate: true, screen: screen }, quiet)];
  }

  // Typed: the same, but anything that isn't clearly one of the screens is left to the normal answers.
  function typedNavigate(req, text, ctx) {
    var list = voiceNavigate(req, text, ctx);
    if (!list) return null;
    // "open stock" and the like may have a real answer on this screen
    if (/^That screen is not part/.test(list[0].content.text) && ctx.screenId !== 'erp.inventory.goods-receipt' && !/stock|inventory/.test(text) && !findScenario(text)) return list;
    return list[0].type === 'navigate' || /^(You are already on|There is no earlier screen|Just say or type)/.test(list[0].content.text) && !/checkout/.test(text) ? list : null;
  }

  // sell / stock (Main Branch Calicut, Kannur) are for product questions.
  // Products the demo can receive. Prices and tax amounts are made up; in the app the vendor price list
  // gives the price and the server works out tax from the product's tax category and the country.
  var GR_CATALOGUE = [
    { name: 'Dark Belgian Assorted Chocolate Box 250 g', id: 'PRD-20311', code: 'DBA-250-BX', sell: 349, sellTax: 16.62, stock: [42, 0], uom: 'Each', price: 250.5, taxPerUnit: 45.09, also: 'chocolates choco belgium gram grams' },
    { name: 'Hazelnut Praline Box', id: 'PRD-20325', code: 'HZP-BX', sell: 820, sellTax: 39.05, stock: [16, 8], uom: 'Box', price: 610, taxPerUnit: 109.8, also: 'pralines hazel nut' },
    { name: '7up 500 ml', id: 'PRD-10422', code: '7UP-500', sell: 40, sellTax: 1.90, stock: [4, 60], uom: 'Each', price: 32, taxPerUnit: 5.76, also: 'sevenup soda' },
    { name: 'Masala Chips 52 g', id: 'PRD-10560', code: 'MCH-52', sell: 20, sellTax: 0.95, stock: [75, 40], uom: 'Each', price: 16, taxPerUnit: 2.88, also: 'chip gram grams' },
    { name: 'Fresh Milk 1 L', id: 'PRD-10871', code: 'FMK-1L', sell: 62, sellTax: 2.95, stock: [38, 6], uom: 'Each', price: 54, taxPerUnit: 2.7, also: 'litre liter' },
    { name: 'Sample Water 500 ml', id: 'PRD-10310', code: 'SWT-500', sell: 20, sellTax: 0.95, stock: [120, 90], uom: 'Each', price: 12, taxPerUnit: 2.16, also: 'waters' }
  ];
  var NUM_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  // "two hundred and fifty" -> 250, "ten seven up" -> "10 7up" (not 17)
  function wordsToNumbers(text) {
    var out = [], cur = null, last = null; // last: size of the last number word, so 20 + 5 joins but 10 + 7 does not
    function flush() { if (cur !== null) out.push(String(cur)); cur = null; last = null; }
    var w = text.replace(/\ba dozen\b/g, '12').replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/([a-z])-([a-z])/g, '$1 $2').split(/\s+/);
    w.forEach(function (x, i) {
      if (Object.prototype.hasOwnProperty.call(NUM_WORDS, x)) {
        var n = NUM_WORDS[x];
        if (cur === null) cur = n;
        else if (last === 'hundred' || last === 'thousand' || (last === 'tens' && n > 0 && n < 10)) cur += n;
        else { flush(); cur = n; }
        last = n >= 20 ? 'tens' : 'unit';
      } else if (x === 'hundred' && cur !== null) { cur = cur >= 1000 ? Math.floor(cur / 1000) * 1000 + (cur % 1000) * 100 : cur * 100; last = 'hundred'; }
      else if (x === 'hundred' && /^\d+$/.test(out[out.length - 1])) { cur = Number(out.pop()) * 100; last = 'hundred'; }
      else if (x === 'thousand' && cur !== null) { cur *= 1000; last = 'thousand'; }
      else if (x === 'and' && (last === 'hundred' || last === 'thousand') && Object.prototype.hasOwnProperty.call(NUM_WORDS, w[i + 1] || '')) { /* two hundred and fifty */ }
      else { flush(); out.push(x); }
    });
    flush();
    return out.join(' ').replace(/(\d+) point (\d+)/g, '$1.$2')
      .replace(/\b(\d+)7[ -]up\b/g, function (_, d) { return d + '0 7up'; }).replace(/\b7[ -]?up\b/g, '7up');
  }
  // { full: [...] } every word fits; { near: [...] } only some words fit
  function findByWords(phrase, names, also) {
    var words = phrase.replace(/[^a-z0-9. ]/g, ' ').split(/\s+/).filter(function (w) { return w && !/^(of|the|a|an|some|this|that|to|in|store|warehouse)$/.test(w); });
    function stem(w) { return w.replace(/s$/, ''); }
    var scored = names.map(function (n, i) {
      var have = (n + ' ' + ((also && also[i]) || '')).toLowerCase().split(/\s+/).map(stem);
      return { i: i, hits: words.filter(function (w) { return have.indexOf(stem(w)) >= 0; }).length };
    });
    var best = Math.max.apply(null, scored.map(function (s) { return s.hits; }).concat([0]));
    var top = best ? scored.filter(function (s) { return s.hits === best; }).map(function (s) { return s.i; }) : [];
    return best && best === words.length ? { full: top, near: [] } : { full: [], near: top };
  }
  function findProduct(phrase, products) {
    var all = products || GR_CATALOGUE;
    var r = findByWords(phrase, all.map(function (p) { return p.name; }), all.map(function (p) { return p.also; }));
    function get(i) { return all[i]; }
    return { full: r.full.map(get), near: r.near.map(get) };
  }
  // The product a question names: "price of 7up", "how much is milk", "7up stock". Null = none named (or "this product").
  // { phrase, sure } - sure: the wording can only be about a product, so an unknown name gets "I couldn't find it".
  var NOT_A_PRODUCT = /\b(this|that|these|those|it|its|them|items?|products?|goods|lines?|receipts?|sales?|total|sub ?total|tax|vat|gst|discount|orders?|po|vendor|supplier|purchase|delivery|customer|today|yesterday|month|week|day|year|loyalty|shift|cash|drawer|bill|invoice|payment|everything|all|returns?|refund|laybuy|warehouse|one|we|you|change|stock|price|cheaper|low|good|register|po-?\d+)\b/;
  function askedProduct(text) {
    var x = politeOff(wordsToNumbers(politeOff(text))), m;
    if (/^(change|set|update|edit|override|raise|lower|reduce|increase|how (do|can|to))\b/.test(x)) return null; // "change the price of …"
    do { m = x; x = x.replace(/\s+(here|today|right now|currently|left|available|in stock|on hand|each|(in|at) (the |this |our |my )?(store|shop|warehouse|branch|kannur|calicut|main branch( calicut)?)( store)?)$/, ''); } while (x !== m);
    var sure = x.match(/\b(?:price|cost|details?|stock|stock level|margin|price history)(?: on hand)? (?:of|for|on|about) (.+)$/) || x.match(/^how much (?:is|are|does|for) (.+?)(?: cost| sell for)?$/);
    var loose = !sure && (x.match(/^how many (.+?)(?: (?:do|are|is|have|in|we)\b.*)?$/) || x.match(/^(?:is|are|do we have|have we got|do you have) (?:any )?(.+?)$/) ||
      x.match(/^(?:what is |what's |show(?: me)? |check |give me |tell me |find )?(?:the )?(.+?)(?:'s)? (?:selling |sale )?(?:price|cost|stock|details?)$/));
    var got = sure || loose;
    if (!got) return null;
    var phrase = got[1].replace(/^(the|a|an|any|some|our|one) /, '').trim();
    if (!phrase || NOT_A_PRODUCT.test(phrase)) return null;
    return { phrase: phrase, sure: !!sure };
  }
  // The product of the line on the Sell screen in this demo.
  var SELL_LINE = { name: 'Dark Belgium Chocolate', id: 'PRD-10021', code: 'ABC-12345-S-BL', uom: 'Each', sell: 213, sellTax: 10.14, stock: [18, 0], also: 'belgian choco chocolates' };
  // Answer about the product that was named, or say it wasn't found. Never another product's figures.
  function productAnswer(text, ctx) {
    var q = askedProduct(text);
    if (!q) return null;
    var gr = ctx.screenId === 'erp.inventory.goods-receipt', nofb = { enabled: false, value: null };
    var r = findProduct(q.phrase);
    // the receipt's own product has fuller stock and purchase answers; "chocolate" on Sell means the line on the screen
    if (gr ? r.full.length === 1 && r.full[0] === GR_CATALOGUE[0] && /stock|how many|do we have|margin|profit|last|previous|history|purchase/.test(text) : /^pos\.|PRD-10021/.test(ctx.screenId || '') && findByWords(q.phrase, [SELL_LINE.name], [SELL_LINE.also]).full.length) return null;
    function chips(list) { return { feedback: nofb, followUps: list.slice(0, 4).map(function (p) { return 'Price of ' + p.name; }) }; }
    if (r.full.length > 1) return [envelope('text', { text: 'Which one do you mean?' }, chips(r.full))];
    if (!r.full.length) {
      if (!q.sure) return null;
      return [envelope('text', { text: 'I couldn\'t find "' + q.phrase + '" in your products.' + (r.near.length ? ' Did you mean one of these?' : ' Check the spelling, or search for it on the screen.') },
        r.near.length ? chips(r.near) : { feedback: nofb })];
    }
    return productCard(r.full[0], gr, text);
  }
  function productCard(p, gr, text) {
    var nofb = { enabled: false, value: null };
    var rows = [{ label: gr ? 'Selling price' : 'Price at this store', value: money(p.sell) }];
    if (gr) rows.push({ label: 'Vendor price', value: money(p.price) });
    rows.push({ label: 'In stock · Main Branch Calicut', value: qty(p.stock[0], p.uom) }, { label: 'In stock · Kannur', value: qty(p.stock[1], p.uom) });
    var list = [envelope('lookup', { text: p.name + ' (' + p.code + ')', record: { type: 'Product', id: p.id, display: p.name, code: p.code }, asOf: now(), rows: rows,
      link: { label: 'Open product', route: '/erp/products/' + p.id } })];
    if (gr && /margin|profit|last|previous|history|purchase/.test(text)) list.push(envelope('text', { text: 'I don\'t have earlier purchases of ' + p.name + ', so I can only show today\'s prices.' }, { feedback: nofb }));
    return list;
  }
  function spokenDate(x) {
    var d = new Date(), M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    if (/^today('?s date)?$/.test(x)) { /* today */ }
    else if (x === 'yesterday') d.setDate(d.getDate() - 1);
    else {
      var m = x.match(/^(\d{1,2})(?:st|nd|rd|th)?(?: of)? ([a-z]{3,9})(?:,? (\d{4}))?$/), n = x.match(/^([a-z]{3,9}) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/);
      var day = m ? m[1] : n && n[2], mon = M.indexOf(((m ? m[2] : n && n[1]) || '').slice(0, 3)), yr = m ? m[3] : n && n[3];
      if (!day || mon < 0) return null;
      var want = new Date(Number(yr) || d.getFullYear(), mon, Number(day));
      if (want.getMonth() !== mon) return null;
      if (!yr && want > d) want.setFullYear(want.getFullYear() - 1); // "28 December" said in January
      d = want;
    }
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  // Entry commands on Goods Receipt, spoken or typed. Null = not a command (it is answered as a question).
  // waiting: { qty, price, options } after "which one?". Returns { action } | { say, chips?, waiting? } | { readBack }.
  // where: { screenId, products } when it is not the receipt (see cartCommand)
  function receiptCommand(raw, voice, waiting, where) {
    var products = (where && where.products) || GR_CATALOGUE, screenId = (where && where.screenId) || 'erp.inventory.goods-receipt';
    // on Sell, "chocolate" is the single bar, not the box
    function find(phrase) { var f = findProduct(phrase, products); return where && f.full.length > 1 && f.full.indexOf(SELL_LINE) >= 0 ? { full: [SELL_LINE], near: [] } : f; }
    var x = politeOff(wordsToNumbers(politeOff(String(raw || '').toLowerCase()))), m;
    var N = '(\\d+(?:\\.\\d+)?)';
    function act(name, args) { return { action: { screenId: screenId, name: name, args: args } }; }
    function names(list) { return list.map(function (p) { return p.name; }).join(', or '); }
    // which line: "it" / nothing = the last one touched, "line 2", or a product name
    function onLine(phrase, name, args) {
      var p = (phrase || '').trim().replace(/^(of|for|on|to)\s+/, ''), ln = p.match(/^(?:the )?line (?:number )?(\d+)$/);
      if (!p || /^(it|that|this|them|(the |that |this )?(last )?(line|item|product|one))$/.test(p)) args.line = null;
      else if (ln) args.line = Number(ln[1]);
      else {
        var f = find(p);
        if (f.full.length === 1) args.product = f.full[0].name;
        else if (f.full.length || f.near.length) return { say: 'Which product do you mean: ' + names(f.full.length ? f.full : f.near) + '?' };
        else return null;
      }
      return act(name, args);
    }
    function add(p, qtyN, price, bulk) {
      if (bulk && bulk !== p.uom.toLowerCase()) return { say: p.name + ' is counted in the unit "' + p.uom + '" here, not by the ' + bulk + '. Please say the number of units. Nothing was added.' };
      if (where) {
        if (price != null) return { say: 'I can add it at the store price only. To change a price, use More Options on the line. Nothing was added.' };
        return act('addLine', { name: p.name, code: p.code, uom: p.uom, price: p.sell, tax: p.sellTax, stock: p.stock[0], qty: qtyN });
      }
      return act('addLine', { name: p.name, uom: p.uom, price: price != null ? price : p.price, givenPrice: price != null, taxPerUnit: p.taxPerUnit, catalogPrice: p.price, qty: qtyN });
    }

    if (waiting) {
      var pick1 = /^(yes|yeah|yep|that one|yes that one|correct)$/.test(x) && waiting.options.length === 1 ? waiting.options : find(x.replace(/^(yes|the)\s+/, '')).full;
      if (pick1.length === 1) return add(pick1[0], waiting.qty, waiting.price, waiting.bulk);
      if (/^(no|none|neither|cancel|never ?mind)$/.test(x)) return { say: 'Okay, nothing was added.' };
    }
    if (/^(how|why|what|which|when|where|who|is|are|does|do|did|can|should|will)\b/.test(x) && !/^what (have i|did i) (entered|enter|added|add)/.test(x)) return null;

    if (/^(undo|undo (that|it|the last (one|change|entry))|take that back)$/.test(x)) return act('undo', {});
    if (/^(read (it|that|this|the receipt|everything|the lines)( back)?( to me)?|read back|what (have i|did i) (entered|enter|added|add)( so far)?)$/.test(x)) return { readBack: true };
    if (/^(clear|remove|delete) (all|everything|all (the )?lines)$/.test(x)) return { say: 'I can\'t clear the whole receipt this way. Use Clear All on the screen, or tell me which line to remove.' };
    if (voice && /^(save|complete|submit|post|finish|finali[sz]e)( (it|this|that|the|as|a|draft|receipt|goods|grn))*$/.test(x)) {
      return { say: 'I can fill in the receipt, but saving needs your tap. Check the lines, close Copilot, then tap Draft or Complete at the bottom of the screen.' };
    }

    // header fields
    if ((m = x.match(/^(?:(?:set|enter|add|change|update|put) )?(?:the )?(?:vendor |supplier )?invoice(?: number| no\.?)?(?: is| to| as)? (.+)$/)) && /\d/.test(m[1])) {
      return act('setInvoice', { value: m[1].replace(/\s*\b(forward )?slash\b\s*/g, '/').replace(/\s*\b(dash|hyphen)\b\s*/g, '-').replace(/\s+/g, '').toUpperCase() });
    }
    if ((m = x.match(/^(?:(?:set|enter|change|update|put) )?(?:the )?(?:receipt |received |invoice )?date(?: is| to| as)? (.+)$/))) {
      var iso = spokenDate(m[1]);
      return iso ? act('setDate', { value: iso }) : { say: 'I didn\'t catch the date. Say it like: date today, or date 22 December.' };
    }
    if ((m = x.match(/^(?:(?:set|change|switch|update) )?(?:the )?warehouse(?: is| to| as)? (.+)$/))) {
      var w = findByWords(m[1], GR_DATA.warehouses), hit = w.full;
      if (hit.length === 1) return act('setWarehouse', { value: GR_DATA.warehouses[hit[0]] });
      return { say: 'Which warehouse: ' + GR_DATA.warehouses.join(', or ') + '?' };
    }

    // line values. Discount and price come before quantity, so "set price to 12" is never a quantity.
    if (/\bon (the )?total\b/.test(x)) return null;
    if ((m = x.match(new RegExp('^(?:(?:set|change|make|update|give|add|enter) )?(?:the |a )?discount( (?:of|for|on) .+?)?(?: to| is| as| of)? ' + N + ' ?(?:%|percent)?$')))) return onLine(m[1] || '', 'setDiscount', { value: Number(m[2]) });
    if ((m = x.match(new RegExp('^(?:(?:set|give|add|apply|enter) )?(?:a )?' + N + ' ?(?:%|percent) discount((?: (?:to|for|on) .+)?)$')))) return onLine(m[2], 'setDiscount', { value: Number(m[1]) });
    if ((m = x.match(new RegExp('^(?:(?:set|change|make|update|enter) )?(?:the )?(?:unit )?(?:price|cost|rate)( (?:of|for|on) .+?)?(?: to| is| as)? (?:₹|rs\\.? ?)?' + N + '(?: rupees| each)?$')))) return onLine(m[1] || '', 'setPrice', { value: Number(m[2]) });
    if ((m = x.match(new RegExp('^(?:(?:set|change|make|update|enter) )?(?:the )?(?:quantity|qty)( (?:of|for|on) .+?)?(?: to| is| as)? ' + N + '$')))) return onLine(m[1] || '', 'setQty', { value: Number(m[2]) });
    if ((m = x.match(new RegExp('^(?:set|change|make|update) (.+?)(?: quantity| qty)?(?: to| as)? ' + N + '$')))) return onLine(m[1], 'setQty', { value: Number(m[2]) });
    if ((m = x.match(new RegExp('^add ' + N + ' more(?: (.+))?$')))) return onLine(m[2] || '', 'changeQty', { value: Number(m[1]) });

    // remove
    if ((m = x.match(/^(?:remove|delete|take out|take off) (.+)$/))) {
      var part = m[1].match(new RegExp('^' + N + ' (.+)$')); // "remove 5 chocolates" lowers the quantity; it does not delete the line
      return part ? onLine(part[2], 'changeQty', { value: -Number(part[1]) }) : onLine(m[1], 'removeLine', {});
    }

    // add a line: "add 10 7up", "enter 5 boxes of hazelnut praline at 600", "add chips quantity 20"
    if ((m = x.match(/^(add|enter|put in|put|scan|receive) (.+)$/))) {
      var verb = m[1], rest = m[2], price = null, qtyN = null, bulk = null, a;
      if ((a = rest.match(new RegExp('\\s+(?:at|@|price)(?: a)?(?: price)?(?: of)? (?:₹|rs\\.? ?)?' + N + '(?: rupees)?(?: each)?$')))) { price = Number(a[1]); rest = rest.slice(0, a.index); }
      if ((a = rest.match(new RegExp('\\s+(?:quantity|qty|x) ' + N + '$')))) { qtyN = Number(a[1]); rest = rest.slice(0, a.index); }
      else if ((a = rest.match(new RegExp('^' + N + ' (.+)$')))) { qtyN = Number(a[1]); rest = a[2]; }
      if (qtyN !== null) {
        if ((a = rest.match(/^(box|boxes|cartons?|cases?|crates?|dozens?|packs?)\s+(?:of\s+)?(.+)$/))) { bulk = a[1] === 'boxes' ? 'box' : a[1].replace(/s$/, ''); rest = a[2]; }
        else rest = rest.replace(/^(pieces?|pcs|units?|each|nos|numbers|bottles?|packets?|bags?)\s+(of\s+)?/, '');
      }
      var f = find(rest);
      if (!f.full.length && !f.near.length) {
        if (qtyN === null || verb === 'receive') return null; // "add batch and expiry", "receive goods for this PO": a question
        return { say: 'I can\'t find "' + rest + '" in this vendor\'s products, so nothing was added. In this demo you can add: ' + products.map(function (p) { return p.name; }).join(', ') + '.' };
      }
      if (f.full.length === 1) return add(f.full[0], qtyN === null ? 1 : qtyN, price, bulk);
      if (qtyN === null && !f.full.length) return null;
      var opts = f.full.length ? f.full : f.near;
      return { say: (opts.length === 1 ? 'Did you mean ' + opts[0].name + '?' : 'Which one: ' + names(opts) + '?') + ' Nothing was added yet.',
        chips: opts.slice(0, 3).map(function (p) { return 'Add ' + (qtyN === null ? 1 : qtyN) + ' ' + p.name + (price != null ? ' at ' + price : ''); }),
        waiting: { qty: qtyN === null ? 1 : qtyN, price: price, bulk: bulk, options: opts } };
    }
    return null;
  }
  // The same commands on the Sell cart: "add 2 7up to the cart", "remove milk", "change 7up to 5", "undo".
  // Prices come from the store's price list; discounts and price changes stay on the screen (role limits).
  var SELL_PRODUCTS = [SELL_LINE].concat(GR_CATALOGUE);
  function cartCommand(raw, voice, waiting) {
    var x = politeOff(String(raw || '').toLowerCase()).replace(/\s+(?:in ?to|to|in|on|from|off) (?:the |my |this )?(?:cart|basket|sale|bill|order)$/, '');
    if (/^(check ?out|pay|pay now|take (the )?payment|(complete|finish) (the |this )?(sale|payment|checkout))$/.test(x)) return { say: 'I can fill the cart, but payment needs your tap. Tap Checkout when the cart is right.' };
    if (/^(clear|empty) (the |my )?(cart|basket|sale)$/.test(x)) x = 'clear all';
    if (/\b(drawer|cash|float|customers?|discount|percent|minutes?|loyalty|points|notes?|coupon|voucher|gift)\b|%/.test(x)) return null;
    var c = receiptCommand(x, voice, waiting, { screenId: 'pos.sell', products: SELL_PRODUCTS });
    if (!c || c.readBack) return c;
    if (c.action && ['addLine', 'setQty', 'changeQty', 'removeLine', 'undo'].indexOf(c.action.name) < 0) return null;
    if (c.say) c.say = c.say.replace('clear the whole receipt this way. Use Clear All on the screen', 'clear the whole cart this way. Use Clear all on the screen').replace(/ in this vendor's products/, ' in your products')
      .replace(/^I can fill in the receipt.*$/, 'I can fill the cart, but payment needs your tap. Tap Checkout when the cart is right.');
    return c;
  }
  function cartReadBack(sd) {
    var lines = sd.lines || [];
    if (!lines.length) return [envelope('text', { text: 'The cart is empty.' }, { feedback: { enabled: false, value: null } })];
    return [envelope('lookup', { text: 'Cart', subtitle: lines.length + (lines.length === 1 ? ' line' : ' lines'), asOf: now(), table: { columns: ['Product', 'Qty'] },
      rows: lines.map(function (l) { return { label: l.name, value: qty(l.qty, l.uom) }; }).concat([{ label: 'Grand Total', value: money((sd.totals || {}).grand || 0) }]) })];
  }
  function receiptReadBack(sd) {
    var lines = sd.lines || [];
    if (!lines.length) return [envelope('text', { text: 'There are no lines on this receipt yet.' })];
    return [envelope('lookup', { text: 'Goods Receipt (draft)', subtitle: lines.length + (lines.length === 1 ? ' line' : ' lines') + ', not saved by me', asOf: now(),
      table: { columns: ['Product', 'Qty'] }, rows: lines.map(function (l) { return { label: l.name, value: qty(l.qty, l.uom) }; }) }),
      envelope('text', { text: (sd.missing || []).length ? 'Still empty: ' + sd.missing.join(' and ') + '.' : 'The invoice number and date are filled in. When it all looks right, close Copilot and tap Complete.' }, { feedback: { enabled: false, value: null } })];
  }

  function findScenario(text) {
    for (var i = 0; i < SCENARIOS.length; i++) if (SCENARIOS[i].match.test(text)) return SCENARIOS[i];
    return null;
  }

  function createMockApi(opts) {
    var options = opts || {};
    var latency = options.latency || 700;
    var getRole = options.getRole || function () { return 'manager'; };
    var flows = {};        // conversationId -> { name, data }
    var failedOnce = {};   // conversationId -> true
    var titled = {};       // conversationId -> true once a conversationTitle was sent
    var assistantName = options.assistantName || 'Copilot';
    var lastQ = {};        // conversationId -> last real question (for "what about …", "why?", "tell me more")
    var mood = {};         // conversationId -> 'asked' after "how are you" (so "good" / "busy" gets a reply)
    var handover = {};     // conversationId -> { agent, turns } while a support person is in the chat
    var agentNo = 0;
    var lastAnswer = {};   // conversationId -> the last answer, to notice a repeat
    var whichOne = {};     // conversationId -> { qty, price, options } after "which one?" on Goods Receipt

    // Proposed: the first answer in a conversation carries a short conversationTitle (shown on the minimized bar).
    function withTitle(req, list, title, lang) {
      if (!title || titled[req.conversationId] || !list.length) return list;
      titled[req.conversationId] = true;
      list[0].conversationTitle = title[lang] || title.en;
      return list;
    }
    function runScenario(sc, req, ctx, lang, ar) {
      var x = { ar: ar && lang === 'ar', lang: lang, ctx: ctx, role: getRole(), id: id, now: now };
      var list = sc.answer(x).map(function (m) {
        var extra = m[2] || null;
        if (extra && extra.followUps && !extra.followUps.length) { extra = Object.assign({}, extra); delete extra.followUps; }
        return envelope(m[0], m[1], extra, lang);
      });
      return withTitle(req, list, sc.title, lang);
    }

    function reply(req) {
      var text = (req.text || '').toLowerCase();
      var ctx = req.context || {};
      var ar = req.locale === 'ar' || /[؀-ۿ]/.test(req.text || '');
      var lang = ar ? 'ar' : 'en';
      var flow = flows[req.conversationId];

      // Create-by-chat: collecting details. A field answer (req.field, sent after Add / Edit on the
      // details card) sets one field; free text "Beverages, 20, box" still fills the missing ones in order.
      if (flow && flow.name === 'create_product' && flow.stage === 'collect') {
        var raw = (req.text || '').trim();
        if (req.field) setProductField(flow, req.field, raw);
        else {
          var parts = raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
          ['category', 'salesPrice', 'uom'].filter(function (k) { return !hasField(flow, k); }).forEach(function (k, n) {
            if (parts[n]) setProductField(flow, k, parts[n]);
          });
        }
        if (!productReady(flow)) return [productDetails(flow)];
        flow.stage = 'preview';
        flow.token = id('pv');
        return [preview(flow)];
      }

      // ---------- human chat: support person, small talk, follow-on questions ----------
      // the demo forgets the live chat on page reload; the widget still says it is with a person (req.mode)
      if (req.mode === 'agent' && !handover[req.conversationId]) handover[req.conversationId] = newHandover(2);
      if (handover[req.conversationId]) return agentReply(req, text);
      if (!ar) {
        var cmdList = commandReply(req, text, ctx);
        if (cmdList) return cmdList;
      }
      var small = smallTalk(req, text, ctx, ar, lang);
      if (small) return small;
      var follow = text.match(/^(?:and|what about|how about|same for|and for)\s+(.+)$/) || (/^(why\??|tell me more|more|explain( that| it)?|go on|details?)\.?$/.test(text) ? [text, text] : null);
      if (follow && lastQ[req.conversationId]) {
        // a short follow-on question: read it together with the last question
        // "price of 7up" then "what about milk": the same question about another product
        var swap = askedProduct(lastQ[req.conversationId].toLowerCase()) && findProduct(follow[1].replace(/[?.!]+$/, '')).full.length;
        if (swap) { req = Object.assign({}, req, { text: 'price of ' + follow[1] }); text = req.text.toLowerCase(); }
        else {
        text = (lastQ[req.conversationId] + ' ' + follow[1]).toLowerCase();
        req = Object.assign({}, req, { text: lastQ[req.conversationId] + ' ' + follow[1] });
        }
      } else lastQ[req.conversationId] = req.text;
      delete mood[req.conversationId];

      if (/(create|add|make|new|register) (a )?(new )?product|^new product/.test(text)) {
        var name = (req.text.match(/(?:called|named)\s+(.+)$/i) || [])[1] || '';
        var nf = newProductFlow(req.conversationId);
        if (name.trim()) nf.data.name = name.trim();
        return [productDetails(nf)];
      }

      // ---------- a question that names a product ----------
      var named = !ar && productAnswer(text, ctx);
      if (named) return withTitle(req, named, { en: 'Product details' }, 'en');

      // ---------- spoken-style questions (Dashboard, Goods Receipt, POS, any screen) ----------
      if (!ar) {
        var va = voiceAnswers(text, ctx, getRole());
        if (va && va.rewrite) { text = va.rewrite; req = Object.assign({}, req, { text: va.rewrite }); }
        else if (va) return withTitle(req, va.list, va.title, 'en');
      }

      // ---------- Goods Receipt screen (Beta 3, node 2421:3799) ----------
      // The front end sends what is on the screen in context.screenData; the "backend" adds
      // purchase orders, price history and supplier data from GR_DATA. All made up.
      if (ctx.screenId === 'erp.inventory.goods-receipt') {
        var grAnswer = goodsReceiptReply(text, ctx, getRole());
        if (grAnswer) return withTitle(req, grAnswer.list, grAnswer.title, 'en');
      }

      // ---------- Dashboard (Home) screen ----------
      // Figures come from context.screenData; alerts and approvals from DASH_DATA. All made up.
      if (ctx.screenId === 'erp.home.dashboard' && !ar) {
        var dbAnswer = dashboardReply(text, ctx, getRole());
        if (dbAnswer) return withTitle(req, dbAnswer.list, dbAnswer.title, 'en');
      }

      if (/loyalty|ولاء/.test(text)) {
        var canChange = getRole() === 'manager';
        return [envelope('option_disabled', ar ? {
          feature: 'برنامج الولاء',
          reason: 'برنامج الولاء غير مفعّل لهذا المتجر، لذلك لا يظهر في شاشة الدفع.',
          settingsPath: ['الإعدادات', 'المتجر', 'خيارات نقطة البيع', 'برنامج الولاء'],
          userCanChange: canChange,
          setting: canChange ? { route: '/settings/store/pos-options' } : null
        } : {
          feature: 'Loyalty',
          reason: 'Loyalty is turned off for this store, so it does not appear on the payment screen.',
          settingsPath: ['Settings', 'Store', 'POS Options', 'Loyalty'],
          userCanChange: canChange,
          setting: canChange ? { route: '/settings/store/pos-options' } : null
        }, {
          actions: [canChange
            ? { id: id('act'), action: 'open_setting', style: 'primary' }
            : { id: id('act'), action: 'ask_admin', style: 'secondary' }]
        }, lang)];
      }

      var sc = findScenario(text);
      if (sc && sc.key === 'price_check' && !ar) {
        // this answer is only for the product on the screen
        var onScreen = /^pos\.|PRD-10021/.test(ctx.screenId || ''), means = /\b(this|it|item|product|line|choc\w*|belgi\w+)\b|price check/.test(text);
        var sel = ctx.screenId === 'pos.sell' && ctx.screenData ? ctx.screenData.selected : null;
        var selP = sel && sel !== SELL_LINE.name && !/choc|belgi/.test(text) && GR_CATALOGUE.filter(function (p) { return p.name === sel; })[0];
        if (means && selP) return withTitle(req, productCard(selP, false, ''), sc.title, 'en');
        if (means && ctx.screenId === 'erp.inventory.goods-receipt') return withTitle(req, productCard(GR_CATALOGUE[0], true, ''), sc.title, 'en');
        if (means && !onScreen && !/belgi/.test(text)) return [envelope('text', { text: 'Which product? Say or type its name, for example "price of 7up".' }, { feedback: NOFB })];
        if (!means) sc = null;
      }
      if (sc) return runScenario(sc, req, ctx, lang, ar);

      if (/return|refund|أرجع|إرجاع|مرتجع/.test(text)) {
        return [envelope('steps', ar ? {
          intro: 'لإرجاع منتج من عملية بيع سابقة:',
          steps: [
            { text: 'من القائمة الجانبية، اختر المرتجع.' },
            { text: 'ابحث عن الإيصال الأصلي برقمه أو باسم العميل.' },
            { text: 'اختر الأصناف المرتجعة وأدخل الكمية.' },
            { text: 'اختر طريقة الاسترداد وأكمل الإرجاع.' }
          ]
        } : {
          intro: 'To return an item from a previous sale:',
          steps: [
            { text: 'In the side menu, choose Return.' },
            { text: 'Search for the original receipt by its number or by customer.' },
            { text: 'Select the items being returned and enter the quantity.' },
            { text: 'Choose the refund method and complete the return.' }
          ],
          outro: 'If Return is not in the menu, your role may not have return permission.'
        }, null, lang)];
      }

      if (/park|retrieve|hold/.test(text)) {
        return [envelope('text', {
          text: 'Park saves the current cart so you can serve the next customer. Parked carts keep their items and customer. Use Retrieve to bring one back; the number next to Retrieve shows how many are parked.'
        })];
      }

      if (/error|mean/.test(text) && ctx.errorOnScreen) {
        return [envelope('text', {
          text: 'This message means "' + ctx.errorOnScreen.text + '" The item has no stock left at this location, so it cannot be sold until stock is received or moved here. You can check stock at other locations, or ask a manager whether selling without stock is allowed for this store.'
        })];
      }

      if (/stock/.test(text)) {
        var selS = ctx.screenId === 'pos.sell' && ctx.screenData && GR_CATALOGUE.filter(function (p) { return p.name === ctx.screenData.selected; })[0];
        if (selS && !ar) return productCard(selS, false, '');
        return [envelope('lookup', {
          text: 'Stock for Dark Belgium Chocolate',
          asOf: now(),
          rows: [
            { label: 'This store', value: { kind: 'quantity', value: 18, uom: 'Each' } },
            { label: 'Main Warehouse', value: { kind: 'quantity', value: 240, uom: 'Each' } },
            { label: 'Unit price', value: { kind: 'money', amount: 213, currency: 'TENANT_DEFAULT' } }
          ],
          link: { label: 'Open product', route: '/erp/products/PRD-10021' }
        })];
      }

      if (/phone|contact|mobile|email/.test(text)) {
        return [envelope('no_permission', {
          title: 'No access to customer contact details',
          text: 'Ask your admin to grant access to customer contact details.',
          requiredPermission: 'customer.view.contact'
        }, { actions: [{ id: id('act'), action: 'ask_admin', style: 'secondary' }] })];
      }

      if (/top sellers|slow movers|insight/.test(text)) {
        if (!failedOnce[req.conversationId]) {
          failedOnce[req.conversationId] = true;
          var e = new Error('Service unavailable'); e.code = 'ASSISTANT_UNAVAILABLE';
          throw e;
        }
        return [envelope('text', { text: 'Insights such as top sellers come in a later phase. In this demo, the first try fails on purpose so you can see the error and Retry.' })];
      }

      var hint = SCREEN_HINTS[ctx.screenId];
      if (hint && !req._fromHint) {
        var hinted = reply(Object.assign({}, req, { text: hint, _fromHint: true }));
        hinted[0] = Object.assign({}, hinted[0]);
        return [envelope('text', ar
          ? { text: 'لست متأكدًا مما تقصده. بما أنك في شاشة ' + (ctx.screenTitle || '') + '، إليك ما قد يفيد:' }
          : { text: 'Hmm, I didn\'t quite get that. As you\'re on ' + (ctx.screenTitle || 'this screen') + ', this may help:' },
          { feedback: { enabled: false, value: null } }, lang)].concat(hinted);
      }

      if (ctx.screenId === 'erp.home.dashboard' && !ar) {
        return [envelope('text', {
          text: 'Hmm, I didn\'t quite get that, sorry. On the Dashboard I can tell you what needs attention, explain a figure, compare sales with an earlier period, and look up top sellers or low stock. Try one of these:'
        }, { feedback: { enabled: false, value: null }, followUps: ['What needs my attention today?', 'Why are sales different from yesterday?', 'Top selling products this month', 'Talk to a person'] }, lang)];
      }
      if (ctx.screenId === 'erp.inventory.goods-receipt' && !ar) {
        return [envelope('text', {
          text: 'Hmm, I didn\'t quite get that, sorry. On this Goods Receipt I can explain an error, check the receipt against the purchase order, and look up stock, prices, the vendor or when payment is due. Try one of these:'
        }, { feedback: { enabled: false, value: null }, followUps: ["Why can't I complete this receipt?", 'Compare with the purchase order', 'Is another vendor cheaper?', 'Talk to a person'] }, lang)];
      }
      return [envelope('text', ar
        ? { text: 'يمكنني مساعدتك في استخدام هذه الشاشة، وشرح رسائل الخطأ، ومعرفة سبب عدم ظهور خيار. جرّب: لماذا لا يظهر برنامج الولاء؟' }
        : { text: 'Hmm, I\'m not sure I can help with that one. I can explain how to do things on this screen, what an error means, or why an option is missing. Try: "Why can\'t I see Loyalty?", "How do I do a return?" or "Create a product".' },
        ar ? null : { followUps: ['Talk to a person'] }, lang)];
    }

    // ---------- create product (Beta 3, section 2383:6475) ----------
    // Goods Receipt entry (spoken or typed) and spoken navigation. The screen makes the change; see screenAction.
    function commandReply(req, text, ctx) {
      var conv = req.conversationId, voice = req.input === 'voice';
      var sell = ctx.screenId === 'pos.sell';
      if (sell || ctx.screenId === 'erp.inventory.goods-receipt') {
        var c = (sell ? cartCommand : receiptCommand)(text, voice, whichOne[conv]);
        delete whichOne[conv];
        if (c && c.readBack) return (sell ? cartReadBack : receiptReadBack)(ctx.screenData || {});
        if (c && c.action) return [envelope('text', { text: '' }, { screenAction: c.action, feedback: { enabled: false, value: null } })];
        if (c) {
          if (c.waiting) whichOne[conv] = c.waiting;
          return [envelope('text', { text: c.say }, Object.assign({ feedback: { enabled: false, value: null } }, c.chips ? { followUps: c.chips } : {}))];
        }
      }
      else {
        // "add 2 7up" where there is nothing to add it to: say where it works
        var other = cartCommand(text, voice, null);
        if (other && other.action && other.action.name === 'addLine') return [envelope('text', { text: 'I can\'t add products on ' + (ctx.screenTitle || 'this screen') + '. Say or type "open POS" to add them to the cart, or "open Goods Receipt" to receive them.' }, { feedback: { enabled: false, value: null } })];
      }
      return voice ? voiceNavigate(req, text, ctx) : typedNavigate(req, text, ctx);
    }
    function newProductFlow(convId) {
      var f = { name: 'create_product', id: id('flow'), stage: 'collect', data: {} };
      flows[convId] = f;
      return f;
    }
    function hasField(flow, k) {
      var d = flow.data;
      return k === 'name' ? !!d.name : k === 'category' ? !!d.category : k === 'salesPrice' ? d.price > 0 : !!d.uom;
    }
    function setProductField(flow, k, v) {
      if (!v) return;
      if (k === 'name') flow.data.name = v;
      else if (k === 'category') flow.data.category = v;
      else if (k === 'uom') flow.data.uom = v;
      else if (k === 'salesPrice') { var n = parseFloat(v.replace(/[^\d.]/g, '')); if (n > 0) flow.data.price = n; }
    }
    function productReady(flow) { return hasField(flow, 'name') && hasField(flow, 'category') && hasField(flow, 'salesPrice'); }
    function productFields(flow) {
      var d = flow.data;
      return [
        { key: 'name', label: 'Product Name', required: true, example: 'Sample Water 500 ml', value: d.name ? { kind: 'text', value: d.name } : null },
        { key: 'category', label: 'Category', required: true, example: 'Beverages', value: d.category ? { kind: 'text', value: d.category } : null },
        // the example is a typed amount, so the front end formats it in the tenant currency
        { key: 'salesPrice', label: 'Sales Price', required: true, example: { kind: 'money', amount: 20, currency: 'TENANT_DEFAULT' }, value: d.price ? { kind: 'money', amount: d.price, currency: 'TENANT_DEFAULT' } : null },
        { key: 'uom', label: 'Unit of Measure', required: false, example: 'Box', value: d.uom ? { kind: 'text', value: d.uom } : null }
      ];
    }
    function productDetails(flow) {
      return envelope('ask_details', {
        title: 'Product details',
        subtitle: 'Complete the fields below in chat.',
        flow: 'create_product',
        flowId: flow.id,
        fields: productFields(flow)
      }, { feedback: { enabled: false, value: null } });
    }
    function gridFields(flow) {
      if (!flow.data.uom) flow.data.uom = 'Each';
      return productFields(flow).filter(function (f) { return f.key !== 'name'; })
        .map(function (f) { return { key: f.key, label: f.label, value: f.value }; });
    }
    function preview(flow) {
      return envelope('preview_confirm', {
        title: flow.data.name,
        text: null,
        flow: 'create_product',
        flowId: flow.id,
        recordType: 'Product',
        previewToken: flow.token,
        fields: gridFields(flow)
      }, {
        feedback: { enabled: false, value: null },
        actions: [
          { id: id('act'), action: 'confirm', style: 'primary' },
          { id: id('act'), action: 'edit', style: 'secondary' },
          { id: id('act'), action: 'cancel', style: 'secondary' }
        ]
      });
    }

    function action(req) {
      var flow = flows[req.conversationId];
      switch (req.action) {
        case 'confirm':
          if (!flow || flow.token !== req.previewToken) {
            return [envelope('error', { code: 'PREVIEW_EXPIRED', text: 'This preview is no longer valid. Nothing was created. Please start again.', retryable: false })];
          }
          delete flows[req.conversationId];
          return [envelope('success', {
            text: 'Product created',
            flow: 'create_product',
            flowId: flow.id,
            record: { type: 'Product', id: 'PRD-10045', display: flow.data.name },
            badge: 'In catalog',
            fields: gridFields(flow),
            alert: { title: 'Product created', text: 'Your product was created successfully. The item is now available in your product catalog.' },
            link: { label: 'Open Product Catalog', route: '/erp/products?highlight=PRD-10045' }
          }, {
            feedback: { enabled: false, value: null }
          })];
        case 'edit':
          if (!flow) return [];
          flow.stage = 'collect';
          return [productDetails(flow)];
        case 'cancel':
          delete flows[req.conversationId];
          return [envelope('text', { text: 'Cancelled. Nothing was created.' }, { feedback: { enabled: false, value: null } })];
        case 'start_flow':
          return [productDetails(newProductFlow(req.conversationId))];
        case 'ask_admin':
          return [envelope('text', { text: 'I sent your request to your administrator. In the real app this would raise a ticket or notification; that is still to be decided.' }, { feedback: { enabled: false, value: null } })];
        default:
          return [];
      }
    }

    // ---------- human chat ----------
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
    function firstName(req) { var u = req.user || {}; return String(u.displayName || u.name || '').split(' ')[0]; }
    var NOFB = { enabled: false, value: null };
    function handoverOffer(req, ctx, lead) {
      return envelope('text', {
        text: (lead ? lead + ' ' : '') + 'I can pass this chat to a person from the Posibolt support team. They will see this conversation, the screen you are on (' +
          (ctx.screenTitle || 'this screen') + ') and your role. Shall I connect you?'
      }, {
        feedback: NOFB, handoverOffer: true,
        actions: [
          { id: id('act'), action: 'handover', style: 'primary', label: 'Connect me' },
          { id: id('act'), action: 'handover_decline', style: 'secondary', label: 'Not now' }
        ]
      });
    }
    // Greetings, thanks, "how are you", "who are you", goodbyes, frustration and "talk to a person".
    function smallTalk(req, text, ctx, ar, lang) {
      var name = firstName(req), conv = req.conversationId, t = text.replace(/[!.?,\s]+$/, '').trim();
      var screen = ctx.screenTitle || 'this screen';
      var hour = new Date().getHours();
      var tod = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
      function say(en, arText, extra) {
        return [envelope('text', { text: ar && arText ? arText : en }, Object.assign({ feedback: NOFB }, extra || {}), lang)];
      }
      if (/\b(human|real person|a person|someone real|live (agent|chat|person)|an agent|support (team|agent|person)|customer (care|support|service)|talk to support|contact support|call support|speak to (someone|a person|support))\b|التحدث مع شخص|موظف/.test(t)) {
        return [handoverOffer(req, ctx, ar ? null : 'Of course.')];
      }
      if (/(useless|not helpful|doesn'?t help|didn'?t help|not working|wrong answer|that'?s wrong|stupid|annoying|frustrat|waste of time)/.test(t)) {
        return [handoverOffer(req, ctx, 'I\'m sorry, that\'s frustrating. Could you tell me a bit more about what you\'re trying to do? Or, if you prefer,')];
      }
      if (/^(hi+|hello|hey+|hiya|yo|good (morning|afternoon|evening)|greetings|namaste|salaam|مرحبا|السلام عليكم|أهلا)( there| copilot| posi| [a-z]+)?$/.test(t)) {
        return say(pick([
          (/^good /.test(t) ? tod : 'Hi') + (name ? ' ' + name : '') + '! Nice to see you. What can I do for you on ' + screen + '?',
          'Hello' + (name ? ' ' + name : '') + '! How can I help you today?',
          tod + (name ? ', ' + name : '') + '! What are you working on? I\'m happy to help.'
        ]), 'مرحبًا' + (name ? ' ' + name : '') + '! كيف يمكنني مساعدتك اليوم؟');
      }
      if (/^(how are you|how r u|how are u|how'?s it going|how do you do|how are things|what'?s up|sup|كيف حالك)( today| doing)?$/.test(t)) {
        mood[conv] = 'asked';
        return say(pick(['I\'m doing well, thanks for asking! How\'s your day going at the store?', 'All good here, thank you! How about you, busy day?']),
          'بخير، شكرًا لسؤالك! كيف يسير يومك؟');
      }
      if (mood[conv] === 'asked' && t.split(' ').length <= 6) {
        delete mood[conv];
        if (/(busy|hectic|tired|stress|bad|not (good|great)|rough|long day)/.test(t)) return say('Sounds like a busy one. I\'ll keep things quick. What do you need?', 'يبدو يومًا مزدحمًا. سأختصر. ماذا تحتاج؟');
        if (/(good|great|fine|ok|okay|well|not bad|alright|fantastic|awesome)/.test(t)) return say('Glad to hear it! What can I help you with?', 'يسعدني ذلك! بماذا أساعدك؟');
      }
      if (/^(who are you|what are you|what'?s your name|your name|are you (a )?(bot|robot|human|real|ai)|من أنت)$/.test(t)) {
        return say('I\'m ' + assistantName + ', the Posibolt assistant. I\'m an AI, not a person, so I can make mistakes. I can explain screens and messages, look things up and help you create records. If you\'d rather talk to a person, just say "talk to a person".',
          'أنا ' + assistantName + '، مساعد Posibolt. أنا ذكاء اصطناعي ولست شخصًا، لذلك قد أخطئ.');
      }
      if (/^(thanks|thank you|thank u|thx|ty|cheers|thanks a lot|thank you so much|much appreciated|great thanks|ok thanks|perfect thanks|شكرا|شكرًا)( [a-z]+)?$/.test(t)) {
        return say(pick(['You\'re welcome' + (name ? ', ' + name : '') + '!', 'Happy to help!', 'Anytime! Anything else I can do?', 'Glad that helped. Just ask if anything else comes up.']),
          'على الرحب والسعة!');
      }
      if (/^(ok|okay|k|cool|great|nice|got it|alright|perfect|sounds good|awesome|understood|noted|حسنا)$/.test(t)) {
        return say(pick(['Great! Anything else I can help with?', 'Perfect. Let me know if you need anything else.', 'Got it. I\'m here if you need me.']), 'رائع! هل تحتاج شيئًا آخر؟');
      }
      if (/^(sorry|my bad|oops)/.test(t)) return say('No problem at all! What would you like to do?', 'لا مشكلة! ماذا تريد أن تفعل؟');
      if (/^(bye|goodbye|see you|see ya|that'?s all|nothing else|no thanks|no thank you|i'?m done|مع السلامة)$/.test(t)) {
        return say(pick(['Bye for now' + (name ? ', ' + name : '') + '! I\'ll be right here if you need me.', 'Take care! Have a good rest of the day.']), 'إلى اللقاء! أنا هنا إذا احتجت إليّ.');
      }
      if (/(joke|weather|football|cricket|movie|news|bitcoin|recipe|song)/.test(t) && !ar) {
        return say('Ha, I wish I could help with that! I only know about POSX: how things work on a screen, what a message means, and quick lookups. What can I help you with there?');
      }
      return null;
    }
    // A support person in the chat (simulated in this demo; a real backend would route to the support desk).
    function agentMsg(req, text) {
      return { id: id('m'), role: 'agent', type: 'text', createdAt: now(), locale: 'en', direction: 'ltr',
        agent: handover[req.conversationId].agent, content: { text: text }, actions: [], feedback: NOFB };
    }
    function notice(text, event) {
      return { id: id('m'), role: 'system', type: 'notice', createdAt: now(), content: { text: text, event: event || null }, actions: [], feedback: NOFB };
    }
    function agentReply(req, text) {
      var h = handover[req.conversationId]; h.turns++;
      var name = firstName(req);
      if (/^(thanks|thank you|thx|cheers|great thanks|ok thanks)/.test(text)) return [agentMsg(req, 'You\'re very welcome' + (name ? ', ' + name : '') + '! Is there anything else I can help with before I close the chat?')];
      if (/^(no|nope|that'?s all|nothing else|bye|i'?m done|all good)/.test(text)) return [agentMsg(req, 'Great. I\'ll end the chat here. ' + assistantName + ' will be back with you. Have a good day!')];
      if (h.turns === 1) return [agentMsg(req, 'Thanks for explaining. Let me look into this for you. Could you tell me which store or register this is on, and roughly when it started?')];
      if (h.turns === 2) return [agentMsg(req, 'Thank you, that helps. I\'ve logged this with the details you gave and passed it to the right team. I\'ll update you here as soon as I hear back, usually within the day.')];
      return [agentMsg(req, pick(['Got it, I\'ve added that to your request.', 'Thanks, noted. Anything else I should know?', 'Understood. I\'ll include that when I follow up.']))];
    }
    function newHandover(turns) {
      return { agent: { id: 'agent-' + (++agentNo), name: 'Priya', team: 'Posibolt Support', initials: 'P', simulated: true }, turns: turns };
    }
    function handoverAction(req) {
      var conv = req.conversationId;
      if (req.action === 'handover') {
        if (!handover[conv]) handover[conv] = newHandover(0);
        var name = firstName(req);
        return [notice('Priya from Posibolt Support joined the chat', 'agent_joined'),
          agentMsg(req, 'Hi' + (name ? ' ' + name : '') + ', I\'m Priya from Posibolt Support. I\'ve read your chat with ' + assistantName + '. How can I help?')];
      }
      if (req.action === 'handover_decline') return [envelope('text', { text: 'No problem! I\'m still here. What else can I help with?' }, { feedback: NOFB })];
      if (req.action === 'end_handover') {
        delete handover[conv];
        return [notice('Priya left the chat', 'agent_left'), envelope('text', { text: 'Welcome back! It\'s ' + assistantName + ' again. Anything else I can help with?' }, { feedback: NOFB })];
      }
      return null;
    }
    // A short, human lead-in before a lookup card ("Sure! Here's what I found.").
    function withLeadIn(list) {
      if (!list.length || list[0].type !== 'lookup' || list[0].role === 'agent') return list;
      return [envelope('text', { text: pick(['Sure! Here\'s what I found.', 'Here you go.', 'Of course, here are the details.', 'Let me show you.']) }, { feedback: NOFB })].concat(list);
    }

    // "Thinking – Step Progress": what Copilot is doing before the answer arrives.
    // A real backend sends these as status updates ({ steps: [{ text, state }] }) through opts.onStatus.
    function stepsFor(req) {
      var text = (req.text || '').toLowerCase();
      var ar = req.locale === 'ar' || /[؀-ۿ]/.test(req.text || '');
      var flow = flows[req.conversationId];
      if (flow && flow.stage === 'collect') return [];
      if (handover[req.conversationId]) return [];
      var ctx = req.context || {};
      if (!ar && ((ctx.screenId === 'erp.inventory.goods-receipt' && receiptCommand(text, req.input === 'voice', whichOne[req.conversationId])) ||
        (ctx.screenId === 'pos.sell' && cartCommand(text, req.input === 'voice', whichOne[req.conversationId])) ||
        (req.input === 'voice' ? voiceNavigate(req, text, ctx) : typedNavigate(req, text, ctx)))) return []; // a command: no "thinking" steps
      if (!ar && productAnswer(text, ctx)) return ['Finding the product', 'Reading prices and stock'];
      if (ctx.screenId === 'erp.inventory.goods-receipt') return grStepsFor(text, ctx.screenData || {});
      if (ctx.screenId === 'erp.home.dashboard' && !ar) { var ds = dashStepsFor(text, ctx.screenData); if (ds.length) return ds; }
      var sc = findScenario(text);
      if (sc && sc.thinking) return (ar && sc.thinking.ar) || sc.thinking.en;
      if (sc) return [];
      if (/loyal|ولاء/.test(text)) return ar
        ? ['قراءة إعدادات المتجر', 'التحقق من طرق الدفع في هذا الجهاز', 'كتابة الإجابة']
        : ['Reading store settings', 'Checking payment modes on this register', 'Writing the answer'];
      if (/return|refund|إرجاع|مرتجع/.test(text)) return ar
        ? ['البحث في المساعدة: المرتجعات', 'التحقق من صلاحيات دورك', 'كتابة الخطوات']
        : ['Searching Help: Returns', 'Checking your role permissions', 'Writing the steps'];
      if (/stock/.test(text)) return ['Finding Dark Belgium Chocolate', 'Checking stock in 2 locations', 'Building the answer'];
      if (/top sellers|slow movers|insight/.test(text)) return ['Reading Sales Report', 'Filtering 4 stores · Today vs Yesterday', 'Building chart…'];
      if (/create|new product|add (a )?(new )?product/.test(text)) return ['Reading your request', 'Checking required product fields'];
      return [];
    }

    return {
      sendMessage: function (req, o) {
        var signal = o && o.signal;
        if (handover[req.conversationId] || req.mode === 'agent') {
          // a person types slower than the assistant
          return wait(1400 + Math.random() * 1200, signal).then(function () { return reply(req); });
        }
        var emit = (o && o.onStatus) || function () {};
        var steps = stepsFor(req);
        var chain = Promise.resolve();
        steps.forEach(function (_, i) {
          chain = chain.then(function () {
            emit({ steps: steps.slice(0, i + 1).map(function (t, j) { return { text: t, state: j < i ? 'done' : 'running' }; }) });
            return wait(steps.length ? 650 : 0, signal);
          });
        });
        return chain
          .then(function () {
            if (steps.length) emit({ steps: steps.map(function (t) { return { text: t, state: 'done' }; }) });
            return wait(steps.length ? 250 : latency + Math.random() * 500, signal);
          })
          .then(function () {
            var list = reply(req);
            // titles for the older built-in answers
            var t = (req.text || '').toLowerCase(), lang = req.locale === 'ar' ? 'ar' : 'en';
            var legacy = /loyalty|ولاء/.test(t) ? { en: 'Loyalty not showing', ar: 'برنامج الولاء' }
              : /return|refund|إرجاع|مرتجع/.test(t) ? { en: 'Returns', ar: 'المرتجعات' }
              : /(create|add|make|new|register) (a )?(new )?product|^new product/.test(t) ? { en: 'New product' }
              : /stock/.test(t) ? { en: 'Stock check' }
              : /park|retrieve/.test(t) ? { en: 'Park and Retrieve' } : null;
            // "why?" / "tell me more" that lands on the same answer again: say so, like a person would
            var key = JSON.stringify(list.map(function (m) { return [m.type, m.content]; }));
            if (/^(why\??|tell me more|more|explain( that| it)?|go on|details?)\.?$/.test(t.trim()) && key === lastAnswer[req.conversationId] && lang === 'en') {
              list = [envelope('text', { text: 'That\'s everything I have on that one, I\'m afraid. I can look at something related, or connect you with a person from support if you need more detail.' },
                { feedback: { enabled: false, value: null }, followUps: ['Talk to a person'] })];
            } else lastAnswer[req.conversationId] = key;
            return withTitle(req, withLeadIn(list), legacy, lang);
          });
      },
      sendAction: function (req, o) {
        var signal = o && o.signal;
        if (req.action === 'handover') {
          var emit = (o && o.onStatus) || function () {};
          var st = ['Finding someone from Posibolt Support', 'Sharing this conversation'];
          emit({ steps: [{ text: st[0], state: 'running' }] });
          return wait(1300, signal).then(function () {
            emit({ steps: [{ text: st[0], state: 'done' }, { text: st[1], state: 'running' }] });
            return wait(1000, signal);
          }).then(function () { emit({ steps: st.map(function (x) { return { text: x, state: 'done' }; }) }); return handoverAction(req); });
        }
        if (req.action === 'handover_decline' || req.action === 'end_handover') return wait(latency, signal).then(function () { return handoverAction(req); });
        return wait(latency, signal).then(function () { return action(req); });
      },
      sendFeedback: function () { return Promise.resolve(); }
    };
  }

  global.PosxChatbotMockApi = { create: createMockApi };
})(window);
