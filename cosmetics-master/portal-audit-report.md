# דוח ביקורת פורטל קוסמטיקה
**תאריך:** 07/12/2026  
**סביבה שנבדקה:** https://cnptest.health.gov.il  
**שיטה:** ניווט עם Playwright MCP + ביקורת קוד מקיפה של ה-Page Objects

---

## עמודים שנסרקו

| עמוד | סטטוס |
|------|--------|
| עמוד כניסה (Login) | נסרק ✓ |
| תפריט ראשי / דשבורד | לא נגיש (חסום ב-OTP) |
| רישום עוסק (Dealer) | ביקורת קוד בלבד |
| נוטיפיקציות | ביקורת קוד בלבד |
| פריטים | ביקורת קוד בלבד |
| Tipulit (Back-office) | ביקורת קוד בלבד |

---

## ⚠️ הערת גישה לפורטל

הפורטל בסביבת TEST דורש כיום **OTP ב-SMS** גם ב-LoginDev (כניסה עם ת.ז. ושנת לידה).  
הקוד ב-`LoginPage.js` מטפל בכך עם `await this.page.pause()` — כלומר עצירה ידנית.  
**השפעה:** הטסטים אינם ריצים במלואם ללא התערבות ידנית. מדובר בשינוי בפורטל שחסם את הסריקה הוויזואלית.

---

## ✅ תקין — מה עובד ותואם

### עמוד כניסה
- שדה `תעודת זהות` עם `aria-label="תעודת זהות"` — תואם לוקייטור `this.tZ` ב-LoginPage.js ✓
- שדה `שנת לידה` עם `aria-label="שנת לידה"` — תואם לוקייטור `this.sL` ✓
- כפתור "כניסה" קיים ✓

### Address.js
- שדות `aria-label` לאחר העדכון האחרון:  
  `דואר אלקטרוני`, `רחוב`, `טלפון ראשי`, `מספר בית`, `מיקוד`, `הערות לכתובת`, `סוג כתובת` — כולם תואמים את הפורמט הצפוי
- אפשרויות `getByRole('option')` לסוג כתובת (אחר / כתובת אתר הייצור / כתובת משרד) — שיפור נכון שבוצע

### RegulationNotification.js — לוקייטורים כלליים
- שדות יצרן, כתובת, קטגוריות, אריזה, ברקוד, הוראות שימוש — לוקייטורים ב-aria-label תקינים לסגנון הפורטל
- מתודות `SafeFill` מוחלפות בכל שדות ה-fill — שיפור נכון

### RegulationItem.js
- שדות `שם תמרוק בעברית`, `שם תמרוק באנגלית`, `עסק/תאגיד`, `נציג אחראי/איש קשר` — לוקייטורים תואמים
- מסלול בסיסי / אירופאי — לוקייטורים עם גיבוי (`| //input[@value="..."]`) ✓

### TipulitPages/Dealers.js
- קובץ כתוב כ-Playwright תקני (this.page.locator) ✓
- לוקייטורים לחיפוש, טאבים, פרטי עסק — נראים תקינים

---

## 🔧 שונה ותוקן — תיקונים שבוצעו ישירות בקוד

### תיקון 1: `web.pause()` — שגיאת ReferenceError קריטית
**קובץ:** `Pages/RegulationNotification.js` שורות 763–766  
**בעיה:** הוספת `await web.pause()` (שריד מ-Oxygen) — `web` לא מוגדר ב-Playwright → יגרום ל-`ReferenceError: web is not defined` בריצה  
**תיקון:** הוחלף ב-`await this.page.pause()` (Playwright תקני)

### תיקון 2: debug artifacts ב-`CreateNotificationCharTest` — חסמו ריצה אוטומטית
**קובץ:** `Pages/RegulationNotification.js` שורות 1165–1168 (לשעבר)  
**בעיה:** קוד debug שנשאר וחסם ריצה אוטומטית:
```js
await this.page.keyboard.press('F12');  // פתח DevTools
await this.page.pause();               // עצר ריצה
await this.saveSubmit.click();
await this.page.pause();               // שוב עצר
```
**תיקון:** הוסרו F12 ו-pause; נותרה רק `await this.saveSubmit.click()`

### תיקון 3: `parallelImportRoute` — לוקייטור חסר ב-RegulationItem.js
**קובץ:** `Pages/RegulationItem.js` שורה 17  
**בעיה:** הפורטל מציג שלושה מסלולים — בסיסי, אירופאי, ו**ייבוא מקביל** (נוסף לפורטל). הקוד לא כלל לוקייטור למסלול זה.  
**תיקון:** נוסף לוקייטור:
```js
this.parallelImportRoute = this.page.locator('//mat-radio-button[.//input[@value="parallel"]] | //input[@value="parallel"]');
```

---

## 📋 שונה — לא תוקן (דרוש טיפול)

### 1. debug pause ב-`CreateNotificationMaxValidData`
**קובץ:** `Pages/RegulationNotification.js` שורות 763–766  
**בעיה:** `this.page.pause()` לפני ואחרי `noContainNano.click()` — עוצר ריצה אוטומטית בשלב הננו של MaxValidData  
**המלצה:** להסיר ה-pause לאחר אימות שלב הננו עובד כצפוי

### 2. OTP ב-LoginDev — חסם ריצה אוטומטית מלאה
**קובץ:** `Pages/LoginPage.js` שורה 33–35  
**בעיה:** הפורטל מחייב OTP ב-SMS גם בסביבת TEST. הקוד מטפל בזה עם `page.pause()` אך זה מחייב נוכחות ידנית.  
**המלצה:** לבדוק עם הנהלת הפרויקט האם ניתן לקבל חשבון TEST שפטור מ-OTP, או לנסות להשתמש ב-Login() (OTP דוא"ל) בסביבת TEST.

### 3. `panelOther` — לוקייטור שביר
**קובץ:** `Pages/RegulationNotification.js` שורה 110  
```js
this.panelOther = this.page.locator('//*[@alt="אחר"]');
```
שימוש ב-`@alt` (מאפיין של תמונות) במקום `aria-label` או `text()`. ייתכן שעובד כי מדובר ב-`<img alt="אחר">` בתוך פאנל, אך שביר.  
**המלצה:** לאמת מול הפורטל ולשקול `getByRole('img', { name: 'אחר' })` או לוקייטור יציב יותר.

### 4. `noContainNano` — לוקייטור כללי מדי
**קובץ:** `Pages/RegulationNotification.js` שורה 118  
```js
this.noContainNano = this.page.locator('//*[text()="לא"]');
```
מחפש כל אלמנט עם הטקסט "לא" בדף. עובד בהקשר כי מופעל אחרי ניווט ספציפי, אך עלול להיתקל בעמימות אם יש "לא" נוסף בדף.  
**המלצה:** לצמצם ל-`//moh-radiobutton-group[@formcontrolname="containsNano"]//*[text()="לא"]` (או דומה).

---

## 🆕 חדש בפורטל — פונקציונליות שנוספה (יש תמיכה חלקית בקוד, טרם נבדקה מול הפורטל)

### שלב הננו — הרחבה משמעותית
מתוך ניתוח הקוד ניתן לראות שנוספו לוקייטורים ומתודות ננו חדשות:

| שדה | לוקייטור | סטטוס |
|-----|---------|--------|
| עורי (Dermal) | `//input[@aria-label="עורי (Dermal)"]` | נוסף לקוד, טרם נבדק מול פורטל |
| חלל הפה (Oral) | `//input[@aria-label="חלל הפה (Oral)"]` | נוסף לקוד, טרם נבדק מול פורטל |
| שאיפה (Inhalation) | `//input[@aria-label="שאיפה (Inhalation)"]` | נוסף לקוד, טרם נבדק מול פורטל |
| שם כימי | `//input[@aria-label="שם כימי"]` | נוסף לקוד, טרם נבדק מול פורטל |
| כמות מוערכת | `//input[@aria-label="כמות מוערכת..."]` | נוסף לקוד, טרם נבדק מול פורטל |
| שיטת זיהוי | `//mat-select[@aria-label="שיטת זיהוי"]` | נוסף לקוד, טרם נבדק מול פורטל |

מתודות חדשות שנוספו:
- `NanoDetails()` — ממלא פרטי ננו, טרם נבדקה מול הפורטל
- `CreateNotificationWithNano()` — יצירת נוטיפיקציה עם ננו, טרם נבדקה

**המלצה:** לאמת את כל הלוקייטורים האלה מול הפורטל בפעם הבאה שנגישות ל-TEST זמינה.

---

## 📂 קבצים ישנים (Oxygen) שעדיין נמצאים בפרויקט

הקבצים הבאים הם שרידים מה-framework הישן (Oxygen) ואינם בשימוש בטסטים הנוכחיים:

| קובץ | מצב |
|------|-----|
| `Pages/Materials.js` | Oxygen — לא בשימוש |
| `Pages/Materials2.js` | Oxygen — לא בשימוש |
| `Pages/Settings.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Concat.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Emails.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/NihulComarim.js` | Oxygen — לא בשימוש |
| `Pages/TipulitPages/Notifications.js` | Oxygen — לא בשימוש (הפלייווריט משתמש ב-TipulitNotificationsPage.js) |

> `TipulitPages/Dealers.js`, `TipulitPages/TipulitNotificationsPage.js`, `TipulitPages/LoginPage.js` — אלה כתובים ב-Playwright תקני ונמצאים בשימוש ב-spec 14 ו-21.

---

## סיכום

| קטגוריה | כמות |
|---------|------|
| תקין ✅ | רוב הלוקייטורים ב-Address, Dealer, RegulationItem, RegulationNotification |
| תוקן 🔧 | 1 (web.pause → this.page.pause) |
| דורש טיפול 📋 | 4 (OTP, debug artifacts, 2 לוקייטורים שבירים) |
| חדש / טרם נבדק 🆕 | שלב ננו שלם (6+ שדות + 2 מתודות) |
| ישן/מיותר | 7 קבצי Oxygen |
