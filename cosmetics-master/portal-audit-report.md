# דוח ביקורת פורטל קוסמטיקה — מהדורה מלאה
**תאריך:** 07/12/2026
**סביבה:** https://cnptest.health.gov.il
**שיטות:** ניווט Playwright MCP + ביקורת קוד + הרצת 137 טסטים (specs 02–21)

---

## סיכום מנהלים

| קטגוריה | פרטים |
|---------|--------|
| טסטים שרצו | 23 מתוך 137 |
| עברו ✅ | 0 |
| נכשלו ❌ | 23 (כולם בגלל OTP timeout) |
| לא רצו | specs 09–21 (114 טסטים) |
| תיקונים שבוצעו בקוד | 3 |
| ממצאים לטיפול | 5 |

---

## חלק א — הרצת הטסטים

### מה רץ
```bash
npx playwright test Tests/02_...spec.js ... Tests/21_...spec.js --reporter=list
# 137 טסטים | 4 workers מקביליים
```

### תוצאה: כל הטסטים נכשלו ב-`beforeEach`

**שגיאה אחידה בכל הכישלונות:**
```
Test timeout of Xms exceeded while running "beforeEach" hook.
Error: locator.fill: Test timeout exceeded.
```

### סיבת השורש — OTP עם ריצה מקבילית

`LoginDev()` ב-`Pages/LoginPage.js` שורה 33:
```js
if (await this.page.locator('//*[contains(text(), "קוד אימות")]').isVisible()) {
    await this.page.pause();  // ← עוצר ומחכה לאישור ידני
}
```

עם 4 workers מקביליים נפתחו 4 דפדפנים בו-זמנית. כל אחד פגע במסך ה-OTP ועצר. לא הוזן OTP בזמן → timeout לכולם.

**בעיה עמוקה יותר:** גם עם worker יחיד — כל טסט מריץ `beforeEach` עם login חדש. כלומר OTP נדרש 137 פעמים (פעם לכל טסט).

### טסטים שנכשלו לפי spec

| Spec | טסטים שנכשלו | Timeout הוגדר |
|------|-------------|--------------|
| 02 — רישום עוסק | 3/3 | 600,000ms (10 דק') |
| 03 — רישום נציג אחראי | 1/1 | 1,200,000ms (20 דק') |
| 04 — שינוי פעילות | 2/2 | 180,000ms (3 דק') |
| 05 — תנאי ייצור נאותים | 2/2 | 240,000ms (4 דק') |
| 06 — עריכת פרטי עסק | 2/2 | 180,000ms (3 דק') |
| 07 — עובד ממונה | 6/6 | 180,000ms (3 דק') |
| 08 — פריטים | 7/7 | 180,000ms (3 דק') |
| 09–21 | לא רצו | — |

---

## חלק ב — ממצאי ביקורת קוד ופורטל

### ✅ תקין — תואם לפורטל

| קומפוננטה | סטטוס |
|-----------|--------|
| עמוד כניסה — שדות ת.ז. ושנת לידה | ✅ aria-label תואם |
| Address.js — כל שדות ה-aria-label | ✅ לאחר תיקון אחרון |
| Address.js — סוג כתובת (getByRole option) | ✅ |
| Dealer.js — ישות משפטית (getByRole combobox) | ✅ לאחר תיקון אחרון |
| RegulationNotification.js — שדות יצרן, כתובת, אריזה, ברקוד | ✅ |
| RegulationItem.js — שדות שם תמרוק, קטגוריה, מסלול | ✅ |
| TipulitPages/Dealers.js — Playwright תקני | ✅ |
| SafeFill — מוחלף בכל שדות ה-fill | ✅ |

---

### 🔧 שונה ותוקן — תיקונים שבוצעו ישירות בקוד

#### תיקון 1: `web.pause()` — ReferenceError קריטי
**קובץ:** `Pages/RegulationNotification.js` שורות 763–766
```js
// לפני (שבור — web לא מוגדר ב-Playwright):
await web.pause();
await this.noContainNano.click();
await web.pause();

// אחרי (תקין):
await this.page.pause();
await this.noContainNano.click();
await this.page.pause();
```

#### תיקון 2: debug artifacts ב-`CreateNotificationCharTest`
**קובץ:** `Pages/RegulationNotification.js` (שורות שהוסרו)
```js
// הוסר:
await this.page.keyboard.press('F12');  // פתח DevTools — לא רצוי
await this.page.pause();               // עצר ריצה
await this.saveSubmit.click();
await this.page.pause();               // עצר שוב

// נשאר:
await this.saveSubmit.click();
```

#### תיקון 3: `parallelImportRoute` — לוקייטור חסר
**קובץ:** `Pages/RegulationItem.js`
```js
// נוסף — מסלול ייבוא מקביל שנמצא בפורטל אך חסר בקוד:
this.parallelImportRoute = this.page.locator(
    '//mat-radio-button[.//input[@value="parallel"]] | //input[@value="parallel"]'
);
```

---

### 📋 ממצאים לטיפול

#### 1. 🔴 OTP חוסם כל הרצה אוטומטית — בעיה קריטית
**קובץ:** `Pages/LoginPage.js` שורות 27–38
**בעיה:** כל `beforeEach` מריץ `LoginDev()` → `page.pause()` → עצירה ידנית.
עם 137 טסטים = 137 פעמי OTP.

**פתרון מומלץ — שמירת session:**
```js
// playwright.config.js — הוספת storageState
use: {
    storageState: 'auth.json'  // שמור session פעם אחת, שתף לכל הטסטים
}

// global-setup.js — login פעם אחת ושמירה
const page = await browser.newPage();
// ... login with OTP once ...
await page.context().storageState({ path: 'auth.json' });
```
כך OTP מוזן פעם אחת בלבד ב-global-setup.

#### 2. 🟡 `page.pause()` ב-`CreateNotificationMaxValidData` שורות 763–766
נשאר בכוונה (debug זמני לשלב הננו). **להסיר** לאחר אימות שלב הננו.

#### 3. 🟡 `noContainNano` — לוקייטור כללי מדי
**קובץ:** `Pages/RegulationNotification.js` שורה 118
```js
// כיום — יתפוס כל "לא" בדף:
this.noContainNano = this.page.locator('//*[text()="לא"]');

// מומלץ — לצמצם לקונטקסט ספציפי:
this.noContainNano = this.page.locator(
    '//moh-radiobutton-group[@formcontrolname="containsNano"]//*[text()="לא"]'
);
```

#### 4. 🟡 `panelOther` — לוקייטור `@alt` שביר
**קובץ:** `Pages/RegulationNotification.js` שורה 110
```js
// כיום:
this.panelOther = this.page.locator('//*[@alt="אחר"]');

// מומלץ:
this.panelOther = this.page.getByRole('img', { name: 'אחר' });
```

#### 5. 🟡 שלב הננו — לא נאומת מול פורטל
הלוקייטורים שנוספו לקוד (טרם נבדקו בפועל):

| שדה | לוקייטור |
|-----|---------|
| עורי (Dermal) | `//input[@aria-label="עורי (Dermal)"]` |
| חלל הפה (Oral) | `//input[@aria-label="חלל הפה (Oral)"]` |
| שאיפה (Inhalation) | `//input[@aria-label="שאיפה (Inhalation)"]` |
| שם כימי | `//input[@aria-label="שם כימי"]` |
| כמות מוערכת | `//input[@aria-label="כמות מוערכת..."]` |
| שיטת זיהוי | `//mat-select[@aria-label="שיטת זיהוי"]` |

**מתודות חדשות שנוספו:** `NanoDetails()`, `CreateNotificationWithNano()` — טרם נבדקו.

---

### 🗑️ קבצים ישנים (Oxygen) — ניתן למחיקה

| קובץ | הערה |
|------|------|
| `Pages/Materials.js` | Oxygen — לא בשימוש |
| `Pages/Materials2.js` | Oxygen — לא בשימוש |
| `Pages/Settings.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Concat.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Emails.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/NihulComarim.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Notifications.js` | Oxygen — Playwright משתמש ב-TipulitNotificationsPage.js |

---

## חלק ג — המלצות לפעולה

### עדיפות גבוהה
1. **תקן את בעיית ה-OTP** — יישם `storageState` ב-`global-setup.js` לכניסה פעם אחת ושיתוף session. בלי זה אין אפשרות להריץ את כל הטסטים.

2. **הסר `page.pause()`** מ-`CreateNotificationMaxValidData` לאחר אימות ננו.

### עדיפות בינונית
3. **תקן לוקייטורים שבירים** — `noContainNano` ו-`panelOther`.
4. **אמת שלב הננו** — 6 שדות + 2 מתודות שנוספו לקוד אך לא נבדקו מול הפורטל.

### עדיפות נמוכה
5. **מחק קבצי Oxygen** — 7 קבצים שאינם בשימוש.

---

## נספח — פרטי כישלונות טסטים

| # | Spec | שם הטסט | Timeout |
|---|------|---------|---------|
| 2 | 02 | רישום עוסק תאגיד | 600,000ms |
| 10 | 02 | רישום תאגיד עם יבואן ונציג | 600,000ms |
| 18 | 02 | רישום עוסק לא תאגיד | 600,000ms |
| 3 | 03 | הקמת תאגיד נציג אחראי | 1,200,000ms |
| 4 | 04 | שינוי פעילות ליבואן ומפיץ | 180,000ms |
| 5 | 04 | שמירה ללא שינוי בפעילות | 180,000ms |
| 1 | 05 | הוספת כתובת ייצור נאותים | 240,000ms |
| 6 | 05 | ריבוי כתובות ייצור נאותים | 240,000ms |
| 7 | 06 | עדכון פרטי עסק + ולידציות | 180,000ms |
| 9 | 06 | עדכון פרטי עסק מהיר | 180,000ms |
| 8 | 07 | כפתור עובד ממונה מוצג (תאגיד) | 180,000ms |
| 11 | 07 | כפתור עובד ממונה לא מוצג | 180,000ms |
| 13 | 07 | הוספת עובד ממונה חדש | 180,000ms |
| 15 | 07 | עריכת פרטי עובד ממונה | 180,000ms |
| 19 | 07 | ניתוק איש קשר | 180,000ms |
| 21 | 07 | עובד ממונה — תווים ומקסימום | 180,000ms |
| 12 | 08 | פריט רגיל — מסלול בסיסי | 180,000ms |
| 14 | 08 | פריט נאות — מסלול אירופאי | 180,000ms |
| 16 | 08 | פריט — אישור נציג אחראי | 180,000ms |
| 20 | 08 | פריט — דחייה נציג אחראי | 180,000ms |
| 22 | 08 | פריט רגיל — תווים ומקסימום | 180,000ms |
| 24 | 08 | פריט נאות — תווים ומקסימום | 180,000ms |
| 26 | 08 | עסק ללא יבואן — אין מסלול אירופאי | 180,000ms |
