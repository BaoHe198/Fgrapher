import { requireSafeDatabase } from "../scripts/check-db-safety.mjs";
import {
  PrismaClient,
  type ExperienceLevel,
  type ProfileCategory,
  type Role,
  type ServiceKind,
} from "@prisma/client";
import bcrypt from "bcryptjs";

import { serviceKindsForRole } from "../src/lib/constants/service-matrix";
import { replaceWeeklyRules } from "../src/services/resource-calendar";

import { seedGeography } from "./seed-geography";

if (process.env.NODE_ENV === "production") {
  throw new Error("Seeding is disabled in production.");
}
requireSafeDatabase();
const db = new PrismaClient();

const SEED_PASSWORD = "Test1234!";

interface ServiceSeed {
  name: string;
  description: string;
  duration: number;
  price: number;
  /** Defaults to the one kind the profile's role implies. */
  kind?: ServiceKind;
}

interface ProfileSeed {
  role: Role;
  displayName: string;
  description: string;
  categories?: ProfileCategory[];
  priceMin?: number;
  priceMax?: number;
  address?: string;
  area?: number;
  amenities?: string[];
  shopName?: string;
  services?: ServiceSeed[];
  height?: number;
  measurements?: string;
  hairColor?: string;
  eyeColor?: string;
  shoeSize?: string;
  experienceLevel?: ExperienceLevel;
  travelWilling?: boolean;
}

interface UserSeed {
  email: string;
  location: string;
  // Name from the geography registry, resolved to a real Ward id in main()
  // once seedGeography() has run. Demo users currently live in HCMC.
  wardName: string;
  username: string;
  firstName: string;
  lastName: string;
  roles: Role[];
  profiles?: ProfileSeed[];
  // "YYYY-MM-DD" — required for every seed user, not just MODEL, matching
  // CLAUDE.md rule 4 (every account 18+, every role). Also load-bearing
  // for (dashboard)/layout.tsx's onboarding gate: a null dateOfBirth is
  // read as "this is a Google OAuth account that never completed
  // /onboarding/complete-profile" — every seed account needs a real value
  // here or it would get redirected there on every dashboard visit.
  dateOfBirth: string;
}

const PHOTOGRAPHER_SERVICES: ServiceSeed[] = [
  {
    name: "Gói chụp ảnh cưới trọn gói",
    description: "Trọn ngày, hai thợ chụp, album ảnh kỹ thuật số đã chỉnh sửa.",
    duration: 480,
    price: 15_000_000,
  },
  {
    name: "Buổi chụp ảnh chân dung",
    description:
      "Chụp một tiếng tại studio hoặc ngoại cảnh, 20 ảnh đã chỉnh sửa.",
    duration: 60,
    price: 2_000_000,
  },
];

const VIDEOGRAPHER_SERVICES: ServiceSeed[] = [
  {
    name: "Gói quay phim cưới trọn gói",
    description:
      "Trọn ngày, có clip teaser trong ngày và phim highlight đầy đủ.",
    duration: 480,
    price: 20_000_000,
  },
  {
    name: "Video highlight sự kiện",
    description: "Quay nửa ngày sự kiện, dựng thành video highlight 3-5 phút.",
    duration: 240,
    price: 8_000_000,
  },
];

const MAKEUP_SERVICES: ServiceSeed[] = [
  {
    name: "Trang điểm cô dâu",
    description: "Trang điểm thử trước và trang điểm chính ngày cưới.",
    duration: 90,
    price: 2_500_000,
  },
  {
    name: "Trang điểm sự kiện",
    description: "Trang điểm cho tiệc, chụp ảnh hoặc sự kiện.",
    duration: 60,
    price: 1_200_000,
  },
];

const MODEL_SERVICES: ServiceSeed[] = [
  {
    name: "Đặt lịch theo giờ",
    description: "Một tiếng chụp, tại bất kỳ địa điểm nào trong thành phố.",
    duration: 60,
    price: 800_000,
  },
  {
    name: "Đặt lịch nửa ngày",
    description: "Buổi chụp 4 tiếng cho editorial hoặc thương mại.",
    duration: 240,
    price: 2_800_000,
  },
];

const STUDIO_SERVICES: ServiceSeed[] = [
  {
    name: "Thuê studio nửa ngày",
    description: "Thuê 4 tiếng, kèm phông cyclorama và bộ đèn cơ bản.",
    duration: 240,
    price: 1_500_000,
  },
  {
    name: "Thuê studio trọn ngày",
    description: "Thuê 8 tiếng, kèm phông cyclorama và bộ đèn cơ bản.",
    duration: 480,
    price: 2_800_000,
  },
  {
    // The case the whole ServiceKind column exists for: a studio that also
    // shoots. Before this, describing it needed a "Photography Studio" role;
    // now it is a STUDIO with a PHOTOGRAPHY package, and a customer
    // searching for photography finds it.
    name: "Chụp ảnh sản phẩm tại studio",
    description: "Ekip của studio chụp, gồm đèn và hậu kỳ cơ bản.",
    duration: 240,
    price: 3_500_000,
    kind: "PHOTOGRAPHY",
  },
];

const COSTUME_SERVICES: ServiceSeed[] = [
  {
    name: "Thuê áo dài 1 ngày",
    description:
      "Áo dài truyền thống, kèm phụ kiện cơ bản. Nhận và trả tại shop.",
    duration: 480,
    price: 500_000,
  },
  {
    name: "Thuê váy cưới 2 ngày",
    description:
      "Váy cưới dáng công chúa hoặc đuôi cá, gồm chỉnh sửa vừa người.",
    duration: 960,
    price: 2_500_000,
  },
];

const USERS: UserSeed[] = [
  {
    email: "photographer@test.com",
    location: "Phường Bến Thành, Thành phố Hồ Chí Minh",
    wardName: "Phường Bến Thành",
    username: "minhanhnguyen",
    firstName: "Minh Anh",
    lastName: "Nguyễn",
    dateOfBirth: "1994-03-12",
    roles: ["PHOTOGRAPHER", "CUSTOMER"],
    profiles: [
      {
        role: "PHOTOGRAPHER",
        displayName: "Minh Anh Nhiếp Ảnh",
        description:
          "Nhiếp ảnh gia cưới và chân dung với 8 năm kinh nghiệm, chuyên ghi lại những khoảnh khắc tự nhiên và trường tồn.",
        categories: ["WEDDING", "PORTRAIT"],
        priceMin: 2_000_000,
        priceMax: 15_000_000,
        services: PHOTOGRAPHER_SERVICES,
      },
    ],
  },
  {
    email: "videographer@test.com",
    location: "Phường Thủ Đức, Thành phố Hồ Chí Minh",
    wardName: "Phường Thủ Đức",
    username: "quochungtran",
    firstName: "Quốc Hùng",
    lastName: "Trần",
    dateOfBirth: "1990-07-22",
    roles: ["VIDEOGRAPHER", "CUSTOMER"],
    profiles: [
      {
        role: "VIDEOGRAPHER",
        displayName: "Quốc Hùng Films",
        description:
          "Quay phim cưới và sự kiện theo phong cách điện ảnh, chuyên kể chuyện bằng hình ảnh tài liệu.",
        categories: ["WEDDING", "EVENT", "MUSIC_VIDEO"],
        priceMin: 5_000_000,
        priceMax: 25_000_000,
        services: VIDEOGRAPHER_SERVICES,
      },
    ],
  },
  {
    email: "makeup@test.com",
    location: "Phường Gia Định, Thành phố Hồ Chí Minh",
    wardName: "Phường Gia Định",
    username: "maihuongle",
    firstName: "Mai Hương",
    lastName: "Lê Thị",
    dateOfBirth: "1996-11-05",
    roles: ["MAKEUP_ARTIST", "CUSTOMER"],
    profiles: [
      {
        role: "MAKEUP_ARTIST",
        displayName: "Mai Hương Makeup",
        description:
          "Chuyên viên trang điểm cô dâu và editorial, nổi tiếng với phong cách tự nhiên, rạng rỡ.",
        categories: ["BRIDAL", "NATURAL", "GLAM"],
        priceMin: 1_000_000,
        priceMax: 5_000_000,
        services: MAKEUP_SERVICES,
      },
    ],
  },
  {
    email: "studio@test.com",
    location: "Phường Bến Thành, Thành phố Hồ Chí Minh",
    wardName: "Phường Bến Thành",
    username: "ducthinhpham",
    firstName: "Đức Thịnh",
    lastName: "Phạm",
    dateOfBirth: "1988-01-30",
    roles: ["STUDIO", "CUSTOMER"],
    profiles: [
      {
        role: "STUDIO",
        displayName: "Đức Thịnh Creative Studio",
        description:
          "Không gian studio sáng, linh hoạt với phông cyclorama và ánh sáng tự nhiên, phù hợp cho chụp ảnh và quay video.",
        categories: ["INDOOR", "CYCLORAMA", "GREEN_SCREEN"],
        priceMin: 500_000,
        priceMax: 2_800_000,
        address: "123 Nguyễn Huệ, Phường Bến Thành, Thành phố Hồ Chí Minh",
        area: 120,
        amenities: ["wifi", "ac", "parking", "changing_room"],
        services: STUDIO_SERVICES,
      },
    ],
  },
  {
    email: "shop@test.com",
    location: "Phường Tân Bình, Thành phố Hồ Chí Minh",
    wardName: "Phường Tân Bình",
    username: "vanlonghoang",
    firstName: "Văn Long",
    lastName: "Hoàng",
    dateOfBirth: "1985-09-18",
    roles: ["CAMERA_SHOP", "CUSTOMER"],
    profiles: [
      {
        role: "CAMERA_SHOP",
        displayName: "Văn Long Camera",
        shopName: "Văn Long Camera",
        description:
          "Cho thuê và bán thiết bị máy ảnh, đèn chiếu sáng — được các nhiếp ảnh gia chuyên nghiệp tin dùng từ 2015.",
        // Camera shops sell via Product listings, not bookable Services.
      },
    ],
  },
  {
    email: "model@test.com",
    location: "Phường An Phú, Thành phố Hồ Chí Minh",
    wardName: "Phường An Phú",
    username: "ngoclinhdo",
    firstName: "Ngọc Linh",
    lastName: "Đỗ",
    roles: ["MODEL", "CUSTOMER"],
    dateOfBirth: "1998-05-14",
    profiles: [
      {
        role: "MODEL",
        displayName: "Ngọc Linh",
        description:
          "Người mẫu thương mại và editorial, 5 năm kinh nghiệm, hoạt động tại Thành phố Hồ Chí Minh.",
        categories: ["COMMERCIAL_MODEL", "FASHION_MODEL"],
        priceMin: 800_000,
        priceMax: 2_800_000,
        services: MODEL_SERVICES,
        height: 175,
        measurements: "34-26-36",
        hairColor: "Đen",
        eyeColor: "Nâu",
        shoeSize: "39",
        experienceLevel: "EXPERIENCED",
        travelWilling: true,
      },
    ],
  },
  {
    email: "costume@test.com",
    location: "Phường Tân Định, Thành phố Hồ Chí Minh",
    wardName: "Phường Tân Định",
    username: "aodaithanhtam",
    firstName: "Thanh Tâm",
    lastName: "Lê",
    roles: ["COSTUME_SHOP", "CUSTOMER"],
    dateOfBirth: "1990-11-02",
    profiles: [
      {
        role: "COSTUME_SHOP",
        displayName: "Thanh Tâm Costume",
        description:
          "Shop cho thuê áo dài, váy cưới và trang phục dạ hội tại Thành phố Hồ Chí Minh. Nhận đặt lịch thử đồ và giao tận nơi trong nội thành.",
        categories: ["AO_DAI", "WEDDING_DRESS", "EVENING_GOWN"],
        priceMin: 500_000,
        priceMax: 3_500_000,
        services: COSTUME_SERVICES,
      },
    ],
  },
  {
    email: "customer@test.com",
    location: "Phường Bến Thành, Thành phố Hồ Chí Minh",
    wardName: "Phường Bến Thành",
    username: "giabaonguyen",
    firstName: "Gia Bảo",
    lastName: "Nguyễn",
    dateOfBirth: "1999-04-08",
    roles: ["CUSTOMER"],
  },
  {
    email: "admin@test.com",
    location: "Phường Bến Thành, Thành phố Hồ Chí Minh",
    wardName: "Phường Bến Thành",
    username: "fgrapheradmin",
    firstName: "Thị Ngọc Anh",
    lastName: "Vũ",
    dateOfBirth: "1992-06-15",
    roles: ["ADMIN", "CUSTOMER"],
  },
  {
    email: "multi@test.com",
    location: "Phường Phú Nhuận, Thành phố Hồ Chí Minh",
    wardName: "Phường Phú Nhuận",
    username: "thanhtungbui",
    firstName: "Thanh Tùng",
    lastName: "Bùi",
    dateOfBirth: "1993-12-01",
    // One provider identity per account (project owner, 22/09/2026). This
    // account used to hold PHOTOGRAPHER + VIDEOGRAPHER, which is the shape
    // that decision removes; a photographer who also films says so with a
    // VIDEOGRAPHY service on their one profile instead.
    roles: ["PHOTOGRAPHER", "CUSTOMER"],
    profiles: [
      {
        role: "PHOTOGRAPHER",
        displayName: "Thanh Tùng Photography",
        description:
          "Nhiếp ảnh gia tự do, nhận chụp cưới, sự kiện và chân dung.",
        categories: ["WEDDING", "PORTRAIT", "EVENT"],
        priceMin: 1_500_000,
        priceMax: 10_000_000,
        services: PHOTOGRAPHER_SERVICES,
      },
    ],
  },
];

// All 7 days (0=Sunday..6=Saturday) — providers decide their own working
// days, the platform doesn't pre-exclude weekends for them (matches
// availability-settings.tsx's DEFAULT_SCHEDULE).
const ALL_WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6];

// Portfolio photos for the seeded providers. Fgrapher is a portfolio
// marketplace, so a seed with no photos left every surface that matters —
// the featured strip, /browse, the profile mosaic — showing placeholder
// tiles, which made the app impossible to evaluate (and looked broken).
//
// Unsplash source URLs, deliberately varied in aspect ratio so the
// profile's masonry grid is exercised by portraits and landscapes rather
// than a uniform set. Not uploaded through Cloudinary: seeding must work
// with no credentials configured, and next.config.ts already allows this
// host. Real uploads take the normal PENDING -> APPROVED path; these are
// seeded APPROVED so the public pages have something to show.
const PORTFOLIO_PHOTOS: Record<
  string,
  { url: string; w: number; h: number }[]
> = {
  PHOTOGRAPHER: [
    { url: "photo-1519741497674-611481863552", w: 800, h: 1200 },
    { url: "photo-1606216794074-735e91aa2c92", w: 800, h: 533 },
    { url: "photo-1511285560929-80b456fea0bc", w: 800, h: 1000 },
    { url: "photo-1583939003579-730e3918a45a", w: 800, h: 1200 },
    { url: "photo-1520854221256-17451cc331bf", w: 800, h: 533 },
    { url: "photo-1522673607200-164d1b6ce486", w: 800, h: 1067 },
  ],
  VIDEOGRAPHER: [
    { url: "photo-1492691527719-9d1e07e534b4", w: 800, h: 533 },
    { url: "photo-1478720568477-152d9b164e26", w: 800, h: 1200 },
    { url: "photo-1574717024653-61fd2cf4d44d", w: 800, h: 533 },
    { url: "photo-1579165466991-467135ad3110", w: 800, h: 1000 },
  ],
  MAKEUP_ARTIST: [
    { url: "photo-1487412947147-5cebf100ffc2", w: 800, h: 1200 },
    { url: "photo-1522335789203-aabd1fc54bc9", w: 800, h: 533 },
    { url: "photo-1512496015851-a90fb38ba796", w: 800, h: 1000 },
    { url: "photo-1596462502278-27bfdc403348", w: 800, h: 1200 },
  ],
  STUDIO: [
    { url: "photo-1598300042247-d088f8ab3a91", w: 800, h: 533 },
    { url: "photo-1595079676339-1534801ad6cf", w: 800, h: 1000 },
    { url: "photo-1560250097-0b93528c311a", w: 800, h: 533 },
  ],
  MODEL: [
    { url: "photo-1524504388940-b1c1722653e1", w: 800, h: 1200 },
    { url: "photo-1529626455594-4ff0802cfb7e", w: 800, h: 1000 },
    { url: "photo-1503342217505-b0a15ec3261c", w: 800, h: 1200 },
    { url: "photo-1502823403499-6ccfcf4fb453", w: 800, h: 533 },
  ],
};

const ALBUM_TITLES: Record<string, string> = {
  PHOTOGRAPHER: "Ảnh cưới & chân dung",
  VIDEOGRAPHER: "Phóng sự cưới",
  MAKEUP_ARTIST: "Trang điểm cô dâu",
  STUDIO: "Không gian studio",
  MODEL: "Ảnh thời trang",
};

const ALBUM_CATEGORIES: Record<string, ProfileCategory> = {
  PHOTOGRAPHER: "WEDDING",
  VIDEOGRAPHER: "WEDDING",
  MAKEUP_ARTIST: "BRIDAL",
  STUDIO: "INDOOR",
  MODEL: "FASHION_MODEL",
};

async function seedPortfolio(profileId: string, role: string) {
  const photos = PORTFOLIO_PHOTOS[role];
  if (!photos) return;

  const album = await db.album.create({
    data: {
      profileId,
      title: ALBUM_TITLES[role] ?? "Portfolio",
      category: ALBUM_CATEGORIES[role],
      isPublished: true,
      sortOrder: 0,
    },
  });

  const created = await Promise.all(
    photos.map((photo, index) =>
      db.profileMedia.create({
        data: {
          profileId,
          albumId: album.id,
          url: `https://images.unsplash.com/${photo.url}?q=80&w=${photo.w}&auto=format&fit=crop`,
          type: "IMAGE",
          order: index,
          width: photo.w,
          height: photo.h,
          moderationStatus: "APPROVED",
          moderatedAt: new Date(),
          // The image-rights checkbox a real upload cannot skip.
          rightsConfirmedAt: new Date(),
        },
      }),
    ),
  );

  await db.album.update({
    where: { id: album.id },
    data: { coverMediaId: created[0]?.id },
  });
}

async function main() {
  await seedGeography(db);

  const wards = await db.ward.findMany({
    select: { id: true, name: true, provinceId: true },
  });
  const wardByName = new Map(
    wards.map((w) => [w.name, { id: w.id, provinceId: w.provinceId }]),
  );

  const emails = USERS.map((u) => u.email);

  const existing = await db.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });
  if (existing.length > 0) {
    const existingIds = existing.map((u) => u.id);

    // Same story for Review -> Booking, and Booking.customer/provider have
    // no onDelete: Cascade (a Restrict FK by default) — delete reviews then
    // bookings referencing these seed users first, or the user delete below
    // fails with a foreign key constraint violation.
    await db.review.deleteMany({
      where: {
        OR: [
          { reviewerId: { in: existingIds } },
          { reviewedId: { in: existingIds } },
        ],
      },
    });
    await db.booking.deleteMany({
      where: {
        OR: [
          { customerId: { in: existingIds } },
          { providerId: { in: existingIds } },
        ],
      },
    });

    // Message.sender/receiver and Order.customer/shop are also no-cascade
    // FKs — clean those up (and their orphaned Conversation rows) too.
    await db.message.deleteMany({
      where: {
        OR: [
          { senderId: { in: existingIds } },
          { receiverId: { in: existingIds } },
        ],
      },
    });
    await db.conversationParticipant.deleteMany({
      where: { userId: { in: existingIds } },
    });
    await db.conversation.deleteMany({ where: { participants: { none: {} } } });
    await db.order.deleteMany({
      where: {
        OR: [
          { customerId: { in: existingIds } },
          { shopId: { in: existingIds } },
        ],
      },
    });

    await db.user.deleteMany({ where: { id: { in: existingIds } } });
  }

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

  for (const seedUser of USERS) {
    const ward = wardByName.get(seedUser.wardName);
    if (!ward) {
      throw new Error(
        `Seed user ${seedUser.email} references unknown wardName "${seedUser.wardName}" — check prisma/data/hcmc-wards.ts`,
      );
    }
    const wardId = ward.id;

    const user = await db.user.create({
      data: {
        email: seedUser.email,
        username: seedUser.username,
        location: seedUser.location,
        wardId,
        firstName: seedUser.firstName,
        lastName: seedUser.lastName,
        // Vietnamese naming order is family name first (Họ Tên) — the
        // reverse of the firstName/lastName field order, which stays as-is
        // since `firstName` is what greeting() etc. use as the informal
        // given name to address someone by.
        name: `${seedUser.lastName} ${seedUser.firstName}`,
        passwordHash,
        emailVerified: new Date(),
        dateOfBirth: new Date(`${seedUser.dateOfBirth}T00:00:00.000Z`),
      },
    });

    const createdRoles = await Promise.all(
      seedUser.roles.map((role) =>
        db.userRole.create({
          data: {
            userId: user.id,
            role,
            active: true,
            ...(role === "MODEL"
              ? { contentGuidelinesAcceptedAt: new Date() }
              : {}),
          },
        }),
      ),
    );

    // Synthetic ACTIVE subscriptions for every seeded paid role — there's no
    // live Stripe account in this environment, so these aren't backed by a
    // real Stripe subscription (stripeSubscriptionId stays null). Without
    // this, every access-control check added in Phase 7
    // (requireActiveSubscription/requirePaidRole) would reject every seeded
    // account, since a bare UserRole row alone no longer grants access.
    //
    // Paid plans, not FREE — the seed exercises the paid path — but with a
    // long term: at 30 days the expiry cron started unpublishing the seed
    // studios and make-up artists a month after every reseed (project
    // owner, 24/09/2026).
    await Promise.all(
      createdRoles
        .filter((ur) => ur.role !== "CUSTOMER" && ur.role !== "ADMIN")
        .map((ur) => {
          const now = new Date();
          const periodEnd = new Date(now);
          periodEnd.setFullYear(periodEnd.getFullYear() + 5);
          return db.subscription.create({
            data: {
              userRoleId: ur.id,
              plan: ur.role,
              status: "ACTIVE",
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
            },
          });
        }),
    );

    for (const profileSeed of seedUser.profiles ?? []) {
      const profile = await db.profile.create({
        data: {
          userId: user.id,
          role: profileSeed.role,
          // Matches what real onboarding persists (src/app/api/profiles/
          // [role]/route.ts) — without this, services/search.ts's province
          // filter (which reads Profile.provinceId, not User.location) has
          // nothing to match against, and every seeded provider silently
          // drops out of any province-filtered /browse search.
          provinceId: ward.provinceId,
          wardId: ward.id,
          displayName: profileSeed.displayName,
          description: profileSeed.description,
          categories: profileSeed.categories ?? [],
          priceMin: profileSeed.priceMin,
          priceMax: profileSeed.priceMax,
          // Every provider profile now needs a private detailed address.
          // Demo profiles without a role-specific studio address reuse the
          // seed user's full address.
          address: profileSeed.address ?? seedUser.location,
          area: profileSeed.area,
          amenities: profileSeed.amenities ?? [],
          shopName: profileSeed.shopName,
          height: profileSeed.height,
          measurements: profileSeed.measurements,
          hairColor: profileSeed.hairColor,
          eyeColor: profileSeed.eyeColor,
          shoeSize: profileSeed.shoeSize,
          experienceLevel: profileSeed.experienceLevel,
          travelWilling: profileSeed.travelWilling ?? false,
          isPublished: true,
        },
      });

      // The ProfileServiceArea row that mirrors Profile.provinceId. Real
      // onboarding writes it too (syncPrimaryServiceArea, called from
      // PATCH /api/profiles/[role]); without it here, every seeded provider
      // is on the map in their province and matched to no request in it —
      // the exact state QA-03 found on the dev database.
      await db.profileServiceArea.create({
        data: {
          profileId: profile.id,
          provinceId: ward.provinceId,
          isPrimary: true,
        },
      });

      await seedPortfolio(profile.id, profileSeed.role);

      if (profileSeed.services && profileSeed.services.length > 0) {
        // The kind comes from the role rather than being repeated on every
        // seeded package: each role in this file offers exactly one kind,
        // and the cross-selling cases (a photographer who also films) are
        // not what the seed is demonstrating.
        const defaultKind = serviceKindsForRole(profileSeed.role)[0];
        if (defaultKind) {
          const rows = profileSeed.services.map((service) => ({
            profileId: profile.id,
            kind: service.kind ?? defaultKind,
            name: service.name,
            description: service.description,
            duration: service.duration,
            price: service.price,
          }));
          await db.service.createMany({ data: rows });
          await db.profile.update({
            where: { id: profile.id },
            data: { serviceKinds: [...new Set(rows.map((r) => r.kind))] },
          });
        }
      }
    }

    // After the profiles, not before: a calendar hangs off a profile's
    // BookableResource now, so there is nothing to attach it to until the
    // profile exists.
    if (seedUser.profiles && seedUser.profiles.length > 0) {
      await replaceWeeklyRules(
        user.id,
        ALL_WEEK_DAYS.map((dayOfWeek) => ({
          dayOfWeek,
          startTime: "09:00",
          endTime: "17:00",
        })),
      );
    }

    console.log(`Seeded ${seedUser.email} (${seedUser.roles.join(", ")})`);
  }

  await seedBookings();
  await seedProducts();
}

// Categories use the canonical codes from lib/validations/product.ts, not
// Vietnamese display labels. They used to be labels, which is how a shop
// ended up with five products on /shop and an empty Sản phẩm tab on its own
// profile (QA-04) — the profile query filters on the canonical list and the
// marketplace one did not.
async function seedProducts() {
  const shop = await db.user.findUniqueOrThrow({
    where: { email: "shop@test.com" },
  });

  const products = [
    {
      name: "Sony A7 IV Mirrorless Camera",
      description:
        "Thân máy mirrorless full-frame 33MP, đã qua sử dụng nhẹ, tặng kèm hai pin.",
      category: "Camera body",
      type: "SALE" as const,
      price: 45_000_000,
      condition: "LIKE_NEW" as const,
      stock: 2,
    },
    {
      name: "Canon RF 24-70mm f/2.8L Lens",
      description:
        "Ống kính zoom tiêu chuẩn, tình trạng rất tốt, không mốc không trầy.",
      category: "Lens",
      type: "SALE" as const,
      price: 38_000_000,
      condition: "GOOD" as const,
      stock: 1,
    },
    {
      name: "Godox AD200 Pro Flash Kit",
      description:
        "Bộ đèn flash di động kèm softbox và chân đèn. Có cho thuê theo ngày.",
      category: "Lighting",
      type: "RENT" as const,
      rentalPrice: 350_000,
      depositAmount: 2_000_000,
      condition: "GOOD" as const,
      stock: 3,
    },
    {
      name: "DJI Ronin RS3 Gimbal",
      description:
        "Gimbal chống rung 3 trục cho máy ảnh mirrorless/DSLR. Bán hoặc cho thuê theo ngày.",
      category: "Support",
      type: "BOTH" as const,
      price: 12_000_000,
      rentalPrice: 500_000,
      depositAmount: 3_000_000,
      condition: "NEW" as const,
      stock: 2,
    },
    {
      name: "Rode Wireless GO II Mic Kit",
      description:
        "Bộ micro không dây cài áo nhỏ gọn, hai máy phát và một máy thu.",
      category: "Audio",
      type: "SALE" as const,
      price: 5_500_000,
      condition: "NEW" as const,
      stock: 0,
    },
  ];

  for (const product of products) {
    await db.product.create({
      data: { ...product, userId: shop.id, isActive: true },
    });
  }

  console.log(`Seeded ${products.length} products for shop@test.com`);
}

async function seedBookings() {
  const [
    photographerUser,
    videographerUser,
    makeupUser,
    studioUser,
    customerUser,
  ] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { email: "photographer@test.com" } }),
    db.user.findUniqueOrThrow({ where: { email: "videographer@test.com" } }),
    db.user.findUniqueOrThrow({ where: { email: "makeup@test.com" } }),
    db.user.findUniqueOrThrow({ where: { email: "studio@test.com" } }),
    db.user.findUniqueOrThrow({ where: { email: "customer@test.com" } }),
  ]);

  const [
    portraitService,
    highlightReelService,
    bridalMakeupService,
    studioHalfDayService,
  ] = await Promise.all([
    db.service.findFirstOrThrow({
      where: {
        name: "Buổi chụp ảnh chân dung",
        profile: { userId: photographerUser.id },
      },
    }),
    db.service.findFirstOrThrow({
      where: {
        name: "Video highlight sự kiện",
        profile: { userId: videographerUser.id },
      },
    }),
    db.service.findFirstOrThrow({
      where: { name: "Trang điểm cô dâu", profile: { userId: makeupUser.id } },
    }),
    db.service.findFirstOrThrow({
      where: {
        name: "Thuê studio nửa ngày",
        profile: { userId: studioUser.id },
      },
    }),
  ]);

  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
  const agoDays = (n: number) => new Date(Date.now() - n * 86_400_000);

  await db.booking.createMany({
    data: [
      {
        customerId: customerUser.id,
        providerId: photographerUser.id,
        serviceId: portraitService.id,
        date: inDays(5),
        startTime: "14:00",
        endTime: "15:00",
        status: "PENDING",
        totalPrice: portraitService.price,
        notes: "Chụp ngoại cảnh, ưu tiên khung giờ hoàng hôn.",
      },
      {
        customerId: customerUser.id,
        providerId: videographerUser.id,
        serviceId: highlightReelService.id,
        date: inDays(10),
        startTime: "09:00",
        endTime: "13:00",
        status: "CONFIRMED",
        totalPrice: highlightReelService.price,
      },
      {
        customerId: customerUser.id,
        providerId: makeupUser.id,
        serviceId: bridalMakeupService.id,
        date: agoDays(5),
        startTime: "07:00",
        endTime: "08:30",
        status: "COMPLETED",
        totalPrice: bridalMakeupService.price,
        completedAt: agoDays(5),
      },
      {
        customerId: customerUser.id,
        providerId: studioUser.id,
        serviceId: studioHalfDayService.id,
        date: agoDays(3),
        startTime: "10:00",
        endTime: "14:00",
        status: "CANCELLED",
        totalPrice: studioHalfDayService.price,
        cancelledBy: customerUser.id,
        cancelReason: "Trùng lịch",
      },
      {
        // Deliberately left unreviewed — exercises the "leave a review" flow
        // (the makeup-artist booking below already has a seeded review, so
        // it can only exercise respond/report, not review creation).
        customerId: customerUser.id,
        providerId: photographerUser.id,
        serviceId: portraitService.id,
        date: agoDays(10),
        startTime: "16:00",
        endTime: "17:00",
        status: "COMPLETED",
        totalPrice: portraitService.price,
        completedAt: agoDays(10),
      },
    ],
  });

  console.log("Seeded 5 bookings for customer@test.com");

  const completedBooking = await db.booking.findFirstOrThrow({
    where: {
      providerId: makeupUser.id,
      customerId: customerUser.id,
      status: "COMPLETED",
    },
  });

  await db.review.create({
    data: {
      bookingId: completedBooking.id,
      reviewerId: customerUser.id,
      reviewedId: makeupUser.id,
      rating: 5,
      content:
        "Chị Mai Hương làm mình cảm thấy rất thoải mái, lớp trang điểm giữ được cả ngày. Rất đáng để đặt lại!",
      response: "Cảm ơn Gia Bảo rất nhiều! Rất vui khi được làm việc cùng bạn.",
      respondedAt: new Date(),
    },
  });

  console.log("Seeded 1 review for makeup@test.com");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
