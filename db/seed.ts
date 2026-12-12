import { getDb } from "../api/queries/connection";
import { settings, users, products, services } from "./schema";

async function main() {
  const db = getDb();

  const [s] = await db.select().from(settings).limit(1);
  if (!s) await db.insert(settings).values({});

  const [admin] = await db.select().from(users).where(eq(users.username, "admin"));
  if (!admin) {
    await db.insert(users).values({ name: "المدير", username: "admin", pin: "1234", role: "admin" });
    console.log("تم إنشاء المستخدم admin برمز 1234");
  }

  const existingServices = await db.select().from(services);
  if (existingServices.length === 0) {
    await db.insert(services).values([
      { name: "بنشر وإصلاح الإطارات", description: "إصلاح الثقوب والتمزقات في الإطار مع الفحص الشامل", price: 15 },
      { name: "تغيير الإطارات", description: "فك وتركيب إطار جديد مع موازنة أولية", price: 20 },
      { name: "ترصيص الإطارات", description: "موازنة دقيقة للعجلات على أجهزة الترصيص الإلكترونية", price: 30 },
      { name: "تغيير الزيوت", description: "تغيير زيت المحرك مع الفلتر وفحص سريع للسيارة", price: 25 },
      { name: "تبديل البطاريات", description: "فك وتركيب بطارية جديدة مع فحص الشحن والدينامو", price: 10 },
      { name: "صيانة الإطارات", description: "تنظيف وتعبئة نيتروجين وفحص ضغط الإطارات", price: 12 },
      { name: "بيع وتركيب الإسبيرات", description: "تركيب قطع الغيار المباعة من المحل مع الضمان", price: 15 },
      { name: "فحص شامل للسيارة", description: "فحص كمبيوتر وعلى الرافعة مع تقرير حالة", price: 50 },
    ]);
    console.log("تم إنشاء الخدمات الأساسية");
  }

  const existingProducts = await db.select().from(products);
  if (existingProducts.length === 0) {
    await db.insert(products).values([
      { name: "إطار ميشلان 205/55 R16", category: "إطارات وكفرات", manufacturer: "Michelin", model: "Primacy 4", purchasePrice: 320, salePrice: 420, quantity: 8, minQuantity: 4 },
      { name: "إطار بريجستون 195/65 R15", category: "إطارات وكفرات", manufacturer: "Bridgestone", model: "Turanza", purchasePrice: 260, salePrice: 340, quantity: 6, minQuantity: 4 },
      { name: "زيت موبيل سوبر 3000 5W-30", category: "زيوت وشحوم", manufacturer: "Mobil", model: "4 لتر", purchasePrice: 55, salePrice: 75, quantity: 24, minQuantity: 6 },
      { name: "زيت كاسترول ماجناتك 10W-40", category: "زيوت وشحوم", manufacturer: "Castrol", model: "4 لتر", purchasePrice: 62, salePrice: 85, quantity: 18, minQuantity: 6 },
      { name: "بطارية AC Delco 70Ah", category: "بطاريات", manufacturer: "AC Delco", model: "DIN70", purchasePrice: 180, salePrice: 240, quantity: 5, minQuantity: 3 },
      { name: "بطارية فيarta 60Ah", category: "بطاريات", manufacturer: "Varta", model: "Blue Dynamic", purchasePrice: 150, salePrice: 200, quantity: 4, minQuantity: 3 },
      { name: "فلتر زيت تويوتا أصلي", category: "فلاتر", manufacturer: "Toyota", model: "90915-YZZE1", purchasePrice: 8, salePrice: 15, quantity: 40, minQuantity: 10 },
      { name: "فلتر هواء هيونداي", category: "فلاتر", manufacturer: "Hyundai", model: "28113-1R100", purchasePrice: 10, salePrice: 18, quantity: 30, minQuantity: 10 },
      { name: "فلتر بنزين نيسان", category: "فلاتر", manufacturer: "Nissan", model: "16400-3RA0A", purchasePrice: 14, salePrice: 25, quantity: 15, minQuantity: 5 },
      { name: "طقم فرامل أمامية بريمبو", category: "إسبيرات السيارات", manufacturer: "Brembo", model: "P85075", purchasePrice: 45, salePrice: 70, quantity: 10, minQuantity: 4 },
      { name: "سير مكينة دايهاتسو", category: "إسبيرات السيارات", manufacturer: "Daihatsu", model: "13514-87215", purchasePrice: 20, salePrice: 35, quantity: 12, minQuantity: 4 },
      { name: "شمعات إشعال NGK", category: "إسبيرات السيارات", manufacturer: "NGK", model: "BKR6E", purchasePrice: 6, salePrice: 12, quantity: 60, minQuantity: 12 },
      { name: "طقم لحام كفرات ماروني", category: "مستلزمات البنشر", manufacturer: "Maruni", model: "GNR-40", purchasePrice: 25, salePrice: 45, quantity: 10, minQuantity: 4 },
      { name: "صمامات إطارات معدنية", category: "مستلزمات البنشر", manufacturer: "عام", model: "طقم 4 صمامات", purchasePrice: 2, salePrice: 5, quantity: 100, minQuantity: 20 },
      { name: "مضخة هواء محمولة", category: "قطع غيار متنوعة", manufacturer: "Michelin", model: "12V", purchasePrice: 35, salePrice: 55, quantity: 7, minQuantity: 3 },
    ]);
    console.log("تم إنشاء عينة البضائع الافتتاحية");
  }
  console.log("انتهى التهيئة");
}

import { eq } from "drizzle-orm";
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
