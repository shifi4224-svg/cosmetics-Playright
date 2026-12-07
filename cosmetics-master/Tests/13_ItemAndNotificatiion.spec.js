require('dotenv').config();
const { test, expect } = require('@playwright/test');
const path = require('path');

// ייבוא המחלקות
const LoginPage = require('../Pages/LoginPage');
const SharedUtils = require('../Pages/SharedUtils');
const RegulationItemPage = require('../Pages/RegulationItem');
const RegulationNotificationPage = require('../Pages/RegulationNotification');
const DealerPage = require('../Pages/Dealer');

test.describe('בדיקות פריטים - הוספת פריט (RegulationItem)', () => {
    let po;
    let env;
    let loginPage;
    let regulationItemPage;
    let regulationNotificationPage;
    let sharedUtils;
    let dealerPage;

    // נותנים לטסט 3 דקות לרוץ עקב תהליך ההוספה שיכול לקחת זמן
    test.setTimeout(180000);

    // מכין את הסביבה לפני כל טסט
    test.beforeEach(async ({ page }) => {
        env = {
            url: process.env.BASE_URL || 'https://cnpdev.health.gov.il',
            user: process.env.USER_ID || '211802848',
            password: process.env.USER_BIRTH_YEAR || '2002',
            name: process.env.USER_NAME || 'שפרה הקר'
        };

        po = {};
        po.dataFolder = path.join(__dirname, '../Data');

        sharedUtils = new SharedUtils(page, po, env, console);
        po.ReadFile = sharedUtils.ReadFile.bind(sharedUtils);
        po.ReadFileUpdate = sharedUtils.ReadFileUpdate.bind(sharedUtils);

        loginPage = new LoginPage(page, po, env, console);
        regulationItemPage = new RegulationItemPage(page, po, env, console);
        regulationNotificationPage = new RegulationNotificationPage(page, po, env, console);
        po.regulationNotification = regulationNotificationPage; // נשמר ב-po כדי ש-OpenItem1 תוכל להשתמש בו
        dealerPage = new DealerPage(page, po, env, console);

        // התחברות ישירה לפורטל - ת"ז ושנת לידה, ללא שלב קוד אימות
        await page.goto('https://cnpdev.health.gov.il/home');
        await page.locator('//*[@aria-label="מספר זהות"]').fill(env.user);
        await page.locator(loginPage.sL).fill(env.password);
        await page.locator(loginPage.bb).click();
        await loginPage.card.waitFor({ state: 'visible' });
        await page.waitForTimeout(5000);
    });

    test('תהליך מלא: הקמת פריט ונוטיפיקציה', async ({ page }) => {
        const totalRuns = 100;
        test.setTimeout(totalRuns * 300000); // 5 דקות לכל סבב
        page.setDefaultTimeout(60000); // פעולה שנתקעת מעל דקה תיכשל עם שם הלוקייטור

        for (let j = 1; j <= totalRuns; j++) {
            console.log(`סבב ${j}/${totalRuns}`);

            const maxAttempts = 3;

            // הקמת פריט ע"י מנכ"ל - אם נכשל (למשל spinner שנתקע) טוענים מחדש את העמוד ומנסים שוב
            let businessName;
            for (let itemAttempt = 1; itemAttempt <= maxAttempts; itemAttempt++) {
                try {
                    if (itemAttempt > 1) {
                        console.log(`ניסיון ${itemAttempt}/${maxAttempts} - מקים את הפריט מחדש`);
                        await page.reload();
                        await page.waitForTimeout(3000);
                    }

                    // קריאת שם העסק מהקובץ
                    businessName = await sharedUtils.OpenPageMancal();
                    console.log(`מקים פריט עבור עסק: ${businessName}`);

                    const uniqueId = Date.now().toString().slice(-4);
                    const itemNameH = `פריט רגיל ${uniqueId}_${j}`;
                    const itemNameE = `Regular Item ${uniqueId}_${j}`;
                    await regulationItemPage.AddItemFast(itemNameH, itemNameE, businessName, 0, false);
                    break;
                } catch (err) {
                    console.log(`שגיאה בהקמת הפריט (ניסיון ${itemAttempt}/${maxAttempts}): ${err.message}`);
                    if (itemAttempt === maxAttempts) throw err;
                }
            }

            // אם יש שגיאה בתהליך הנוטיפיקציה - חוזרים לתפריט הפריטים של הנציג האחראי ומתחילים מהתחלה
            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                try {
                    if (attempt > 1) {
                        console.log(`ניסיון ${attempt}/${maxAttempts} - מתחיל את תהליך הנוטיפיקציה מהתחלה`);
                        await page.keyboard.press('Escape');
                        await page.waitForTimeout(1000);
                    }

                    // מעבר לעסק של נציג אחראי - שלוש רמות
                    // לחיצה על רמה 1 פותחת/סוגרת את התפריט - לוחצים רק אם הוא סגור
                    const rpBusiness = page.locator('body > app-root > div > div > section > moh-sidebar-menu > div > ul.sidebar-items > li:nth-child(4) > div > a')
                        .filter({ has: page.getByText(businessName, { exact: true }) })
                        .first();
                    if (!(await rpBusiness.isVisible())) {
                        await page.locator('body > app-root > div > div > section > moh-sidebar-menu > div > ul.sidebar-items > li:nth-child(4) > a').click();
                        await page.waitForTimeout(1000);
                    }
                    // לחיצה על העסק (רמה 2) פותחת/סוגרת את תת-התפריט - לוחצים רק אם הוא סגור
                    const rpItemsMenu = page.locator('body > app-root > div > div > section > moh-sidebar-menu > div > ul.sidebar-items > li:nth-child(4) > div > div > a').first();
                    if (!(await rpItemsMenu.isVisible())) {
                        await rpBusiness.click();
                        await page.waitForTimeout(1000);
                    }
                    await rpItemsMenu.click();
                    await page.waitForTimeout(1000);

                    // הפריט האחרון שנוצר מופיע בשורה הראשונה בטבלה - אישור ופתיחת טופס הנוטיפיקציה
                    const itemRow = page.locator('//mat-row').first();
                    await itemRow.waitFor({ state: 'visible', timeout: 30000 });
                    await regulationItemPage.ClickOnItem(itemRow, "approve", true);

                    // מילוי הנוטיפיקציה - אותם שלבים כמו ב-CreateNotificationSanity, ללא ולידציות
                    const n = regulationNotificationPage;
                    const v = await n.ReadValues("sanity.txt");

                    // יצרן מקומי
                    await n.israelManufacturerAbroad.click();
                    await n.manufacturerName.fill("אבג");
                    await n.option.first().click();
                    await n.nextStep.click();

                    // קטגוריות
                    await n.category1.click();
                    await n.typeName1.waitFor({ state: 'visible' });
                    await n.typeName1.click();
                    await n.category2.click();
                    await n.typeName2.waitFor({ state: 'visible' });
                    await n.typeName2.click();
                    await n.category3.click();
                    await n.typeName3.waitFor({ state: 'visible' });
                    await n.typeName3.click();

                    // מאפייני ותיאור התמרוק
                    await n.specialPackCheckBox.click();
                    await n.specialPack.click();
                    await n.option.filter({ hasText: 'קפסולה' }).first().click();
                    await n.phases.click();
                    await n.typePhases.click();
                    await n.physicochemical.click();
                    await n.option.filter({ hasText: 'קרם' }).first().click();

                    // קבצים, כמות ואריזה, הוראות שימוש
                    await n.Files(false);
                    await n.packType.click();
                    await n.option.filter({ hasText: 'בקבוק פלסטיק' }).first().click();
                    await n.unitType.click();
                    await n.option.filter({ hasText: 'גרם' }).first().click();
                    await n.amount.fill("2");
                    await n.instructionsForUse.fill(v[2]);

                    // תוקף ותדירות שימוש
                    await n.exp.click();
                    await n.numOfMonth.fill("200");
                    await n.frequencyOfUse.click();
                    await n.option.filter({ hasText: /^\s*פעמיים ביום\s*$/ }).first().click();

                    // גוונים
                    await n.yesShades.click();
                    await n.shadesName.fill(v[3]);
                    await n.filesPage.AtachFile(n.typeFileShades, "Doc1.pdf", "גוון");
                    await n.selectColor.click();
                    await n.colorWhite.click();
                    await n.vehicleType.click();
                    await n.option.filter({ hasText: /^\s*פורמולה מדויקת\s*$/ }).first().click();
                    await page.waitForTimeout(1000);
                    await n.addShade.click();
                    await n.nextStep.click();

                    // חומרים
                    await page.waitForTimeout(5000);
                    await n.oKmaterials.click();
                    await page.waitForTimeout(5000);
                    await n.nextStep.click();
                    await n.nextStep.click();

                    // אוכלוסיית יעד
                    await n.populationTitle.click();
                    await n.populationTitleName.click();
                    await n.nextStep.click();

                    // ננו ושמירה
                    await n.noContainNano.click();
                    await n.saveSubmit.click();
                    if (await sharedUtils.isVisibleSafe(n.manufAddress, 2000)) {
                        await n.manuftype1.click();
                        await n.manufSave.click();
                    }

                    // ולידציה שהנוטיפיקציה נוצרה בהצלחה
                    await n.dialog.waitFor({ state: 'visible' });
                    const notifText = await n.dialog.textContent();
                    expect(notifText).toContain('נוטיפיקציה נשמרה בהצלחה');
                    await n.okEnd.click();
                    break;
                } catch (err) {
                    console.log(`שגיאה בתהליך הנוטיפיקציה (ניסיון ${attempt}/${maxAttempts}): ${err.message}`);
                    if (attempt === maxAttempts) throw err;
                }
            }
        }
    });
});
