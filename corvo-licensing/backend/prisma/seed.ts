import { PrismaClient, PlanInterval } from "@prisma/client";
import { hashPassword } from "../src/utils/crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // Create plans
  const plans = await Promise.all([
    prisma.plan.upsert({
      where: { slug: "weekly" },
      update: {},
      create: {
        slug: "weekly",
        name: "Semanal",
        description: "Acesso por 7 dias",
        priceCents: 2900,
        interval: PlanInterval.WEEKLY,
        durationDays: 7,
        features: { maxDevices: 1, prioritySupport: false },
        isActive: true,
        sortOrder: 1,
      },
    }),
    prisma.plan.upsert({
      where: { slug: "monthly" },
      update: {},
      create: {
        slug: "monthly",
        name: "Mensal",
        description: "Acesso por 30 dias",
        priceCents: 7900,
        interval: PlanInterval.MONTHLY,
        durationDays: 30,
        features: { maxDevices: 2, prioritySupport: true },
        isActive: true,
        sortOrder: 2,
      },
    }),
    prisma.plan.upsert({
      where: { slug: "quarterly" },
      update: {},
      create: {
        slug: "quarterly",
        name: "Trimestral",
        description: "Acesso por 90 dias - 15% off",
        priceCents: 19900,
        interval: PlanInterval.QUARTERLY,
        durationDays: 90,
        features: { maxDevices: 2, prioritySupport: true },
        isActive: true,
        sortOrder: 3,
      },
    }),
    prisma.plan.upsert({
      where: { slug: "yearly" },
      update: {},
      create: {
        slug: "yearly",
        name: "Anual",
        description: "Acesso por 365 dias - 30% off",
        priceCents: 59900,
        interval: PlanInterval.YEARLY,
        durationDays: 365,
        features: { maxDevices: 3, prioritySupport: true },
        isActive: true,
        sortOrder: 4,
      },
    }),
  ]);

  console.log("✅ Plans created:", plans.map((p) => p.slug).join(", "));

  // Create admin user
  const adminPassword = await hashPassword("admin123");
  const admin = await prisma.user.upsert({
    where: { email: "admin@corvo.com" },
    update: {},
    create: {
      email: "admin@corvo.com",
      name: "Admin",
      passwordHash: adminPassword,
      role: "ADMIN",
      emailVerified: new Date(),
    },
  });
  console.log("✅ Admin user created:", admin.email);

  // Create test user
  const testPassword = await hashPassword("test123");
  const testUser = await prisma.user.upsert({
    where: { email: "teste@corvo.com" },
    update: {},
    create: {
      email: "teste@corvo.com",
      name: "Usuário Teste",
      passwordHash: testPassword,
      role: "USER",
      emailVerified: new Date(),
    },
  });
  console.log("✅ Test user created:", testUser.email);

  // Create test licenses
  const monthlyPlan = plans.find((p) => p.slug === "monthly");
  const yearlyPlan = plans.find((p) => p.slug === "yearly");

  if (monthlyPlan) {
    await prisma.license.upsert({
      where: { key: "CRV-ABCD-EFGH-IJKL" },
      update: {},
      create: {
        key: "CRV-ABCD-EFGH-IJKL",
        userId: testUser.id,
        planId: monthlyPlan.id,
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        activatedAt: new Date(),
      },
    });
    console.log("✅ Test license created: CRV-ABCD-EFGH-IJKL");
  }

  if (yearlyPlan) {
    await prisma.license.upsert({
      where: { key: "CRV-MNOP-QRST-UVWX" },
      update: {},
      create: {
        key: "CRV-MNOP-QRST-UVWX",
        userId: testUser.id,
        planId: yearlyPlan.id,
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        activatedAt: new Date(),
      },
    });
    console.log("✅ Test license created: CRV-MNOP-QRST-UVWX");
  }

  // Webhook product maps
  const kirvanoMaps = {
    "prod_weekly": "weekly",
    "prod_monthly": "monthly",
    "prod_quarterly": "quarterly",
    "prod_yearly": "yearly",
  };

  const caktoMaps = {
    "12345": "weekly",
    "12346": "monthly",
    "12347": "quarterly",
    "12348": "yearly",
  };

  for (const [productId, planSlug] of Object.entries(kirvanoMaps)) {
    const plan = await prisma.plan.findUnique({ where: { slug: planSlug } });
    if (plan) {
      await prisma.webhookProductMap.upsert({
        where: { provider_productId: { provider: "KIRVANO", productId } },
        update: { planId: plan.id },
        create: { provider: "KIRVANO", productId, planId: plan.id },
      });
    }
  }

  for (const [productId, planSlug] of Object.entries(caktoMaps)) {
    const plan = await prisma.plan.findUnique({ where: { slug: planSlug } });
    if (plan) {
      await prisma.webhookProductMap.upsert({
        where: { provider_productId: { provider: "CAKTO", productId } },
        update: { planId: plan.id },
        create: { provider: "CAKTO", productId, planId: plan.id },
      });
    }
  }

  console.log("✅ Webhook product maps created");
  console.log("🎉 Seeding completed!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });