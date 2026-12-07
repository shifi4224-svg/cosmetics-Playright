const SharedUtils = require('./SharedUtils');
const ItemsPage = require('./Items');

class RegulationItemPage {
    constructor(page, po, env, log) {
        this.page = page;
        this.po = po;
        this.env = env;
        this.log = log || console;

        this.sharedUtils = new SharedUtils(page, po, env, log);
        this.itemsPage = new ItemsPage(page, po, env, log);

        // Locators
        this.addNew = this.page.locator('//moh-button[@class="addItemBtn"]');
        this.basicRoute = this.page.locator('//mat-radio-button[.//input[@value="basic"]] | //input[@value="basic"]');
        this.europeanRoute = this.page.locator('//mat-radio-button[.//input[@value="european"]] | //input[@value="european"]');
        this.parallelImportRoute = this.page.locator('//mat-radio-button[.//input[@value="parallel"]] | //input[@value="parallel"]');
        this.hebrewCosmetics = this.page.locator('//input[@aria-label="שם תמרוק בעברית"]');
        this.englishCosmetics = this.page.locator('//input[@aria-label="שם תמרוק באנגלית"]');
        this.business = this.page.locator('//input[@aria-label="עסק/תאגיד"]');
        this.rPCosmetics = this.page.locator('//input[@aria-label="נציג אחראי/איש קשר"]');
        this.save = this.page.locator('//moh-button[@textkey="שמירה"]');
        this.back = this.page.locator('//moh-button[@textkey="ביטול"]');
        this.option = this.page.locator('//mat-option');
        this.okEnd = this.page.locator('//button[@class="main-button wide"] | //button[normalize-space()="אישור"] | //button[normalize-space()="OK"]').first();
        this.dialog = this.page.locator('//div[@role="dialog"]');
        this.sadeBar = this.page.locator('//*[@class="sidebar-items"]');
        this.mancal = this.page.locator('//*[contains(text(), "מנכל")]');
        this.rpRole = this.page.locator('//*[contains(text(), "נציג אחראי")]');
        this.points3 = this.page.locator('//button[@class="more-btn ng-star-inserted"]');
        this.edit = this.page.locator('//span[text()="עריכה" or text()= "תיקון נוטיפיקציה"]');

        // External locators used in ClickOnItem directly implemented to avoid 'po' dependency
        this.extOkItem = this.page.locator('//mat-row[@role="row"][1]//button[@title="אשר פריט"]');
        this.extRow = this.page.locator('//mat-row[@role="row"][1]');
        this.extCreateN = this.page.locator('//button[@class="primary-btn"]');
        this.extOkEndNarrow = this.page.locator('//button[@class="main-button narrow"] | //button[normalize-space()="OK"] | //button[normalize-space()="אישור"]');

        // שכפול נוטיפיקציה
        this.duplicateNotifBtn = this.page.locator('//button[contains(., "שכפל נוטיפיקציה")]');
        this.dupTableRows = this.page.locator('//mat-cell[2]');
        this.dupNoData = this.page.locator('//mat-dialog-container//*[contains(text(), "אין נתונים") or contains(text(), "No data") or contains(text(), "לא נמצאו")]');
        this.dupConfirmBtn = this.page.locator('//button[@id="confirm-btn"]');
        this.wizardHeader = this.page.locator('//moh-wizard-header-v4');

    }

    async AddItem(nameH, nameE, euro = 0, flug = true, businessName = "") {
        const b = await this.sharedUtils.OpenPageMancal(businessName);
        await this.addNew.click();

        if (euro === 1) {
            await this.europeanRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                throw new Error("הכפתור 'מסלול אירופאי' לא נמצא במסך. יוצא מהפונקציה ומכשיל את הטסט.");
            });
            await this.europeanRoute.first().click({ force: true });
            await this.okEnd.click();
        } else {
            await this.basicRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                throw new Error("הכפתור 'מסלול בסיסי' לא נמצא במסך. יוצא מהפונקציה ומכשיל את הטסט.");
            });
            await this.basicRoute.first().click({ force: true });
        }

        await this.hebrewCosmetics.waitFor({ state: 'visible', timeout: 5000 });

        if (flug) {
            await this.sharedUtils.CheckCharacters(this.hebrewCosmetics, "שם פריט בעברית", "!%&*)(_+\"W-\\[]ףץת43dדA");
            await this.sharedUtils.CheckMaxLength(this.hebrewCosmetics, 100, "שם פריט בעברית");
            await this.sharedUtils.CheckCharacters(this.englishCosmetics, "שם פריט באנגלית", "!%&*)(_+\"'W-\\[],.43dA");
            await this.sharedUtils.CheckMaxLength(this.englishCosmetics, 100, "שם פריט באנגלית");
        }

        await this.hebrewCosmetics.fill(nameH);
        await this.englishCosmetics.fill(nameE);
        await this.business.click();
        await this.business.fill(b);
        await this.option.click();
        await this.rPCosmetics.click();
        await this.rPCosmetics.fill(this.env.name || "שפרה הקר");
        await this.option.click();
        await this.save.click();
        await this.dialog.waitFor({ state: 'visible', timeout: 10000 });
        const dialogText = await this.dialog.textContent();
        if (dialogText.includes("אנא נסה שוב")) {
            this.log.info("⚠️ שגיאת שרת בהוספת פריט - ממתין להמשך ידני...");
            await this.okEnd.click();
            await this.page.pause();
            await this.save.click();
            await this.dialog.waitFor({ state: 'visible', timeout: 30000 });
        }
        await this.okEnd.click();
        await this.page.reload();
        //await this.sharedUtils.OpenPageMancal(b);
        //await this.addNew.waitFor({ state: 'visible', timeout: 10000 });
    }

    async AddItemFast(nameH, nameE, b, euro = 0, navigateBack = true) {
        const maxRetries = 3;
        const errorDialogLocator = this.page.locator('//*[@role="dialog" and contains(., "אנא נסה שוב")] | //dialog[contains(., "אנא נסה שוב")]');

        // נרשם פעם אחת לפני הלופ
        await this.page.addLocatorHandler(errorDialogLocator, async () => {
            this.log.warn('⚠️ זוהתה הודעת שגיאה באמצע מילוי הטופס - סוגר אוטומטית...');
            const closeBtn = errorDialogLocator.locator('//button[normalize-space()="אישור" or normalize-space()="OK" or normalize-space()="סגור"]').first();
            await closeBtn.click({ timeout: 3000 }).catch(() => { });
        });

        await this.sharedUtils.OpenPageMancal(b);

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                await this.addNew.click();

                if (euro === 1) {
                    await this.europeanRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                        throw new Error("הכפתור 'מסלול אירופאי' לא נמצא.");
                    });
                    await this.europeanRoute.first().click({ force: true });
                    await this.okEnd.click();
                } else {
                    await this.basicRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                        throw new Error("הכפתור 'מסלול בסיסי' לא נמצא.");
                    });
                    await this.basicRoute.first().click({ force: true });
                }

                await this.hebrewCosmetics.waitFor({ state: 'visible', timeout: 5000 });
                await this.hebrewCosmetics.fill(nameH);
                await this.englishCosmetics.fill(nameE);
                await this.business.click();
                await this.business.fill(b);
                await this.option.click();
                await this.rPCosmetics.click();
                await this.rPCosmetics.fill(this.env.name || "שפרה הקר");
                await this.option.click();

                await this.save.click();
                await this.dialog.waitFor({ state: 'visible', timeout: 10000 });
                const dialogText = await this.dialog.textContent();

                if (dialogText.includes("אנא נסה שוב")) {
                    this.log.warn(`⚠️ ניסיון ${attempt}/${maxRetries} - שגיאת שרת אחרי שמירה: "${nameH}" - מנסה שוב...`);
                    await this.okEnd.click();
                    await this.sharedUtils.OpenPageMancal(b);
                    await this.addNew.waitFor({ state: 'visible', timeout: 15000 });
                    continue;
                }

                await this.okEnd.click();
                if (navigateBack) {
                    await this.sharedUtils.OpenPageMancal(b);
                }
                await this.addNew.waitFor({ state: 'visible', timeout: 10000 });
                return;

            } catch (err) {
                await this.page.removeLocatorHandler(errorDialogLocator).catch(() => { });
                this.log.warn(`⚠️ ניסיון ${attempt}/${maxRetries} נכשל (${err.message}) - מנסה לשחזר...`);
                await this.sharedUtils.OpenPageMancal(b);
                await this.addNew.waitFor({ state: 'visible', timeout: 15000 });
                if (attempt === maxRetries) throw err;
            }
        }
    }

    async AddItemCharTest(nameH, nameE, euro = 0, businessName = "") {
        const b = await this.sharedUtils.OpenPageMancal(businessName);
        await this.addNew.click();

        if (euro === 1) {
            await this.europeanRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                throw new Error("הכפתור 'מסלול אירופאי' לא נמצא במסך.");
            });
            await this.europeanRoute.first().click({ force: true });
            await this.okEnd.click();
        } else {
            await this.basicRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                throw new Error("הכפתור 'מסלול בסיסי' לא נמצא במסך.");
            });
            await this.basicRoute.first().click({ force: true });
        }

        await this.hebrewCosmetics.waitFor({ state: 'visible', timeout: 5000 });

        // בדיקת תווים בעברית + מילוי: טקסט הבסיס + התווים המאופשרים
        const hebrewAllowed = await this.sharedUtils.CheckCharactersAndGetAllowed(this.hebrewCosmetics, "שם פריט בעברית");
        await this.hebrewCosmetics.fill(nameH + (hebrewAllowed || ""));

        // בדיקת תווים באנגלית + מילוי: טקסט הבסיס + התווים המאופשרים
        const englishAllowed = await this.sharedUtils.CheckCharactersAndGetAllowed(this.englishCosmetics, "שם פריט באנגלית");
        await this.englishCosmetics.fill(nameE + (englishAllowed || ""));

        await this.business.click();
        await this.business.fill(b);
        await this.option.click();
        await this.rPCosmetics.click();
        await this.rPCosmetics.fill(this.env.name || "שפרה הקר");
        await this.option.click();
        await this.save.click();
        await this.okEnd.waitFor({ state: 'visible', timeout: 5000 });
        await this.okEnd.click();
        await this.sharedUtils.OpenPageMancal(b);
        await this.addNew.waitFor({ state: 'visible', timeout: 10000 });
    }

    async AddMultipleItems(nameH, nameE, totalItems = 20, euro = 0) {
        this.log.info(`מתחיל להוסיף ${totalItems} פריטים`);

        for (let i = 1; i <= totalItems; i++) {
            const itemNameH = `${nameH} ${i}`;
            const itemNameE = `${nameE} ${i}`;

            this.log.info(`מוסיף פריט ${i}/${totalItems}: ${itemNameH}`);
            const b = await this.sharedUtils.OpenPageMancal();

            await this.addNew.click();
            await this.page.waitForTimeout(2000);

            if (euro === 1) {
                await this.europeanRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                    throw new Error("הכפתור 'מסלול אירופאי' לא נמצא במסך. יוצא מהפונקציה ומכשיל את הטסט.");
                });
                await this.europeanRoute.first().click({ force: true });
                await this.okEnd.click();
                this.log.info("פריט נאות");
            } else {
                await this.basicRoute.first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {
                    throw new Error("הכפתור 'מסלול בסיסי' לא נמצא במסך. יוצא מהפונקציה ומכשיל את הטסט.");
                });
                await this.basicRoute.first().click({ force: true });
            }

            await this.page.waitForTimeout(2000);
            await this.hebrewCosmetics.fill(itemNameH);
            await this.englishCosmetics.fill(itemNameE);
            await this.business.click();
            await this.business.fill(b);
            await this.option.click();
            await this.rPCosmetics.click();
            await this.rPCosmetics.fill(this.env.name || "שפרה הקר");
            await this.option.click();
            await this.save.click();
            await this.okEnd.click();
            await this.page.reload();

            if (this.po && this.po.properNotification && typeof this.po.properNotification.Step1 === 'function') {
                await this.po.properNotification.Step1();
            }
        }
        await this.page.reload();
        this.log.info(`הושלמה הוספת ${totalItems} פריטים!`);
    }

    async _openRowItem(row) {
        await row.click();

        if (await this.sharedUtils.isVisibleSafe(this.extCreateN, 2000)) {
            await this.extCreateN.click();
        } else if (await this.sharedUtils.isVisibleSafe(this.points3, 2000)) {
            await this.points3.click();
            await this.edit.click();
        } else {
            this.log.info('לא מצאתי איך לפתוח את הפריט');
        }
    }

    /**
 * לוחצת על פריט בשורה — אישור / דחייה / פתיחה
 *
 * @param {Locator|string|null} rowLocator  - לוקייטור השורה (ברירת מחדל: this.extRow)
 * @param {string}              action      - "approve" | "reject"
 * @param {boolean}             openAfter   - האם לפתוח את הנוטיפיקציה אחרי האישור
 */
    async ClickOnItem(rowLocator = null, action = "approve", openAfter = true) {
        console.log("ClickOnItem נקראה  151עם:", { action, openAfter }); // ← תוסיפי את זה

        try {
            const row = rowLocator
                ? (typeof rowLocator === 'string' ? this.page.locator(rowLocator) : rowLocator)
                : this.extRow;

            const approveBtn = row.locator('//button[@title="אשר פריט"]');
            const rejectItemBtn = row.locator('//button[@title="דחה פריט"]');

            const hasApproveBtn = await this.sharedUtils.isVisibleSafe(approveBtn, 2000);

            if (hasApproveBtn) {

                // ---- דחייה ----
                if (action === "reject") {
                    await rejectItemBtn.click();
                    return;
                }

                // ---- אישור ----
                if (action === "approve") {
                    const confirmBtn = this.page.locator('//button[@class="main-button sm"]');
                    await approveBtn.click();
                    console.log("לחצתי על כפתור אישור פריט, מחכה לדיאלוג 1...  170");
                    // דיאלוג 1 — אישור הפעולה
                    await confirmBtn.waitFor({ state: 'visible', timeout: 10000 });
                    await confirmBtn.click();
                    console.log("לחצתי על כפתור אישור בדיאלוג 1, מחכה לדיאלוג 2...  174");

                    // דיאלוג 2 — הצלחה
                    const successDialog = this.page.locator('//*[@role="dialog"]');
                    await successDialog.waitFor({ state: 'visible', timeout: 10000 });
                    const successText = await successDialog.textContent();
                    //if (!successText.includes("הפריט אושר בהצלחה")) {
                    //    throw new Error(`דיאלוג אישור פריט לא הכיל את המלל הצפוי. התקבל: ${successText}`);
                    //}
                    //const dialog2OkBtn = this.page.locator('//button[@class="main-button sm"]');
                    //await dialog2OkBtn.waitFor({ state: 'visible', timeout: 5000 });
                    //await dialog2OkBtn.click();
                    await confirmBtn.click()
                    await successDialog.waitFor({ state: 'hidden', timeout: 5000 });

                    if (!openAfter) {
                        console.log("לא נפתח נוטיפיקציה אחרי האישור, יוצא מהפונקציה.");
                        return;
                    }

                    // תסריט 2: אישור + פתיחת הנוטיפיקציה
                    await this._openRowItem(row);
                    return;
                }
            }

            // ---- אין כפתור אישור — פתיחה ישירה ----
            await this._openRowItem(row);

        } catch (err) {
            this.log.error('שגיאה ב-ClickOnItem:', err.message);
        }
    }

    /**
     * פונקציית עזר פנימית — פותחת שורה לאחר לחיצה עליה
     */


    /**
     * מחפשת ופותחת פריט לפי שם / סוג / סטטוס
     *
     * @param {string}  b1           - פרמטר לפתיחת העמוד
     * @param {string}  b2           - פרמטר נוסף לפתיחת העמוד
     * @param {string|null} itemName - שם הפריט לחיפוש (אופציונלי)
     * @param {string}  itemType     - סוג הפריט לחיפוש
     * @param {string}  statusFilter - סטטוס לסינון
     * @param {string}  action       - "approve" | "reject"
     * @param {boolean} openAfter    - האם לפתוח את הנוטיפיקציה אחרי האישור
     */
    async OpenItem1(
        b1 = "",
        b2 = "",
        itemName = null,
        itemType = "פריט רגיל",
        statusFilter = 'התקבל ע"י נציג אחראי',
        action = "approve",
        openAfter = true
    ) {
        await this.po.regulationNotification.Open(b1, b2);
        // במקום waitForTimeout(2000) סתמי אחרי הפתיחה, תוסיפי:
        console.log("מחכה שהטבלה תטען אחרי פתיחת העמוד... 221");
        const rowsSelector = this.page.locator("//mat-row");
        const paginationNext = this.page.locator("//*[@class='grid_ar_prev md moh-icon page-button']");
        const page1Button = this.page.locator('(//button[@class="page-button md ng-star-inserted"])[1]');
        await rowsSelector.first().waitFor({ state: 'visible', timeout: 5000 });

        // ---- חיפוש לפי שם ----
        if (itemName) {
            this.log.info(`מחפש לפי שם: ${itemName}`);
            let currentPage = 1;

            do {
                const totalRows = await rowsSelector.count();

                for (let i = 0; i < totalRows; i++) {
                    const rowText = await rowsSelector.nth(i).textContent();

                    if (rowText.includes(itemName)) {
                        this.log.info(`נמצא לפי שם בעמוד ${currentPage}, שורה ${i + 1}`);
                        console.log("נמצא פריט לפי שם, מנסה ללחוץ עליו... 240");
                        await this.ClickOnItem(rowsSelector.nth(i), action, openAfter);
                        return true;
                    }
                }

                if (await this.itemsPage.HasNextPage(paginationNext)) {
                    // במקום waitForTimeout(2000) סתמי אחרי הפתיחה, תוסיפי:
                    await paginationNext.click();
                    await rowsSelector.first().waitFor({ state: 'visible', timeout: 5000 });

                    currentPage++;
                    await this.page.waitForTimeout(2000);
                } else {
                    this.log.warn(`לא נמצא פריט בשם: ${itemName}`);
                    break;
                }

            } while (true);
        }

        // ---- חזרה לעמוד 1 ----
        if (await this.sharedUtils.isVisibleSafe(page1Button, 1000)) {
            await page1Button.click();
            await this.page.waitForTimeout(2000);
        }

        // ---- חיפוש לפי סוג + סטטוס ----
        this.log.info(`מחפש לפי סוג: ${itemType} וסטטוס: ${statusFilter}`);
        let currentPage = 1;

        do {
            const totalRows = await rowsSelector.count();

            for (let i = 0; i < totalRows; i++) {
                const rowText = await rowsSelector.nth(i).textContent();

                if (rowText.includes(itemType) && rowText.includes(statusFilter)) {
                    this.log.info(`נמצא לפי סוג וסטטוס בעמוד ${currentPage}, שורה ${i + 1}`);
                    console.log("נמצא פריט לפי סוג וסטטוס, מנסה ללחוץ עליו... 279");
                    await this.ClickOnItem(rowsSelector.nth(i), action, openAfter);
                    return true;
                }
            }

            if (await this.itemsPage.HasNextPage(paginationNext)) {
                await paginationNext.click();
                currentPage++;
                await this.page.waitForTimeout(2000);
            } else {
                break;
            }

        } while (true);

        this.log.warn('לא נמצא פריט מתאים');
        return false;
    }

    /**
     * מחזירה את הסטטוס של פריט לפי שם
     *
     * @param {string}  itemName - שם הפריט
     * @param {string}  b1       - פרמטר לפתיחת העמוד
     * @param {boolean} yesOpen  - האם לפתוח את העמוד לפני החיפוש
     */
    async GetItemStatus(itemName, b1 = "", yesOpen = true) {
        if (yesOpen) {
            await this.sharedUtils.OpenPageMancal(b1);
            await this.page.waitForTimeout(2000);
        }

        const rowsSelector = this.page.locator("//mat-row");
        const paginationNext = this.page.locator("//*[@class='grid_ar_prev md moh-icon page-button']");
        let currentPage = 1;

        do {
            const totalRows = await rowsSelector.count();

            for (let i = 0; i < totalRows; i++) {
                const row = rowsSelector.nth(i);
                const rowText = await row.textContent();

                if (rowText.includes(itemName)) {
                    const statusCell = row.locator('mat-cell').nth(6);
                    const status = (await statusCell.textContent()).trim();
                    this.log.info(`נמצא פריט "${itemName}" בעמוד ${currentPage}, סטטוס: ${status}`);
                    return status;
                }
            }

            if (await this.itemsPage.HasNextPage(paginationNext)) {
                await paginationNext.click();
                currentPage++;
                await this.page.waitForTimeout(2000);
            } else {
                break;
            }

        } while (true);

        this.log.warn(`לא נמצא פריט בשם: ${itemName}`);
        return null;
    }

    /**
     * לוחץ על שורת פריט בעמוד המנכ"ל, לוחץ על "שכפול נוטיפיקציה",
     * ומחזיר { hasRows, count } — האם יש שורות בטבלת השכפול.
     * אם selectIndex >= 0 — בוחר את השורה הזאת ומחזיר את הנוטיפיקציה המשוכפלת.
     */
    async OpenDuplicateTable(itemName, selectIndex = -1) {
        //await this.sharedUtils.OpenPageMancal();
        const rows = this.page.locator('//mat-row[@role="row"]');
        await rows.first().waitFor({ state: 'visible', timeout: 10000 });
        const total = await rows.count();
        let found = false;
        for (let i = 0; i < total; i++) {
            const rowText = await rows.nth(i).textContent();
            if (rowText.includes(itemName)) {
                await rows.nth(i).click();
                this.log.info(`✅ נלחץ על שורת הפריט: "${itemName}"`);
                found = true;
                break;
            }
        }
        if (!found) throw new Error(`לא נמצא פריט "${itemName}" בטבלת המנכ"ל`);

        await this.duplicateNotifBtn.waitFor({ state: 'visible', timeout: 5000 });
        await this.duplicateNotifBtn.click();
        this.log.info(`✅ נלחץ על כפתור שכפל נוטיפיקציה`);
        await this.page.waitForTimeout(2000);

        const noDataVisible = await this.sharedUtils.isVisibleSafe(this.dupNoData, 3000);
        if (noDataVisible) {
            return { hasRows: false, count: 0 };
        }

        await this.dupTableRows.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => { });
        const count = await this.dupTableRows.count();
        if (count === 0) {
            return { hasRows: false, count: 0 };
        }

        if (selectIndex >= 0) {
            const selectedText = await this.dupTableRows.nth(selectIndex).textContent();
            this.log.info(`✅ נמצאה נוטיפיקציה לשכפול (שורה ${selectIndex}): ${selectedText.trim()}`);
            await this.dupTableRows.nth(selectIndex).click();
            await this.dupConfirmBtn.waitFor({ state: 'visible', timeout: 5000 });
            await this.dupConfirmBtn.click();
            await this.wizardHeader.waitFor({ state: 'visible', timeout: 30000 });
        }

        return { hasRows: true, count };
    }
}

module.exports = RegulationItemPage;