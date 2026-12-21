import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PRODUCT_CATEGORIES } from '@farm2near/shared';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run demo seed script in production environment.');
}

const prisma = new PrismaClient();

async function hash(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

function daysFromNow(n: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

async function main() {
  console.log('Seeding FARM2NEAR Chennai demo dataset...');

  // 1. Seed 8 Product Categories (EN / TA / HI)
  const categoryMap = new Map<string, string>();
  for (const cat of PRODUCT_CATEGORIES) {
    const saved = await prisma.productCategory.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        nameTa: cat.nameTa,
        nameHi: cat.nameHi,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: {
        slug: cat.slug,
        name: cat.name,
        nameTa: cat.nameTa,
        nameHi: cat.nameHi,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryMap.set(cat.slug, saved.id);
  }

  // Dev-only demo password (never used in production; admin reads SEED_ADMIN_PASSWORD if set)
  const demoPassword = await hash('Farm2Near@2026');
  const adminPassword = await hash(process.env.SEED_ADMIN_PASSWORD?.trim() || 'AdminF2N@2026');

  // 2. Admin account
  await prisma.user.upsert({
    where: { email: 'admin@farm2near.local' },
    update: { role: 'ADMIN', accountStatus: 'ACTIVE' },
    create: {
      email: 'admin@farm2near.local',
      phone: '+919840000001',
      passwordHash: adminPassword,
      fullName: 'FARM2NEAR Platform Admin',
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      preferredLanguage: 'EN',
      emailVerifiedAt: new Date(),
    },
  });

  // 3. Realistic Chennai / peri-urban Farmers (6)
  const farmerSeeds = [
    {
      email: 'murugan.farm@farm2near.local',
      phone: '+919840100001',
      fullName: 'Murugan Natarajan',
      farmName: 'Kaveri Green Acres',
      farmNameTa: 'காவிரி பசுமைப் பண்ணை',
      bio: 'Third-generation vegetable grower supplying freshly harvested tomatoes, brinjal, and greens from Tiruvallur.',
      farmType: 'Natural Farming',
      isOrganicCertified: true,
      certificationNo: 'TN-ORG-4412',
      verificationStatus: 'APPROVED' as const,
      farmAddressLine: '14, Pond Road, Kakkalur',
      locality: 'Tiruvallur',
      district: 'Tiruvallur',
      pincode: '602003',
      farmLat: 13.1431,
      farmLng: 79.9089,
      deliveryRadiusKm: 45,
      ratingAvg: 4.8,
      ratingCount: 42,
      completedOrderCount: 118,
    },
    {
      email: 'lakshmi.organics@farm2near.local',
      phone: '+919840100002',
      fullName: 'Lakshmi Sundaram',
      farmName: 'Red Hills Fresh Harvest',
      farmNameTa: 'செங்குன்றம் புதிய அறுவடை',
      bio: 'Early-morning leafy greens and country vegetables just 16 km from North Chennai.',
      farmType: 'Organic Farm',
      isOrganicCertified: true,
      certificationNo: 'TN-ORG-5108',
      verificationStatus: 'APPROVED' as const,
      farmAddressLine: '8, Lake View Lane, Puzhal Road',
      locality: 'Red Hills',
      district: 'Tiruvallur',
      pincode: '600052',
      farmLat: 13.1869,
      farmLng: 80.1932,
      deliveryRadiusKm: 30,
      ratingAvg: 4.9,
      ratingCount: 61,
      completedOrderCount: 174,
    },
    {
      email: 'selvam.orchards@farm2near.local',
      phone: '+919840100003',
      fullName: 'Selvam Krishnan',
      farmName: 'Poonamallee Heritage Farms',
      farmNameTa: 'பூந்தமல்லி பாரம்பரியப் பண்ணை',
      bio: 'Direct-from-farm bananas, guavas, shallots, and spices for Chennai families and shops.',
      farmType: 'Mixed Orchard & Produce',
      isOrganicCertified: false,
      verificationStatus: 'APPROVED' as const,
      farmAddressLine: '22, Trunk Road, Senneerkuppam',
      locality: 'Poonamallee',
      district: 'Tiruvallur',
      pincode: '600056',
      farmLat: 13.0473,
      farmLng: 80.0945,
      deliveryRadiusKm: 25,
      ratingAvg: 4.6,
      ratingCount: 29,
      completedOrderCount: 83,
    },
    {
      email: 'senthil.fields@farm2near.local',
      phone: '+919840100004',
      fullName: 'Senthil Kumar',
      farmName: 'Vandalur Valley Produce',
      farmNameTa: 'வண்டலூர் பள்ளத்தாக்கு விளைபொருட்கள்',
      bio: 'Bulk supplier of Ponni rice, pulses, onions, and drumstick for South Chennai retailers.',
      farmType: 'Grains & Vegetables',
      isOrganicCertified: false,
      verificationStatus: 'APPROVED' as const,
      farmAddressLine: '5, GST Feeder Road, Kolapakkam',
      locality: 'Vandalur',
      district: 'Chengalpattu',
      pincode: '600048',
      farmLat: 12.8926,
      farmLng: 80.0819,
      deliveryRadiusKm: 35,
      ratingAvg: 4.7,
      ratingCount: 33,
      completedOrderCount: 95,
    },
    {
      email: 'anitha.natural@farm2near.local',
      phone: '+919840100005',
      fullName: 'Anitha Rajendran',
      farmName: 'Avadi Terrace & Field Collective',
      farmNameTa: 'ஆவடி இயற்கை விவசாயக் குழு',
      bio: 'Women-led collective specializing in chemical-free greens, turmeric, and seasonal fruits.',
      farmType: 'Collective Natural Farm',
      isOrganicCertified: true,
      certificationNo: 'TN-ORG-6021',
      verificationStatus: 'APPROVED' as const,
      farmAddressLine: '19, Paruthipattu Main Road',
      locality: 'Avadi',
      district: 'Tiruvallur',
      pincode: '600071',
      farmLat: 13.1067,
      farmLng: 80.097,
      deliveryRadiusKm: 25,
      ratingAvg: 4.85,
      ratingCount: 18,
      completedOrderCount: 52,
    },
    {
      email: 'ravi.pending@farm2near.local',
      phone: '+919840100006',
      fullName: 'Ravi Balasubramanian',
      farmName: 'Chengalpattu Sunrise Farm',
      farmNameTa: 'செங்கல்பட்டு உதயப் பண்ணை',
      bio: 'New paddy and vegetable grower awaiting verification.',
      farmType: 'Traditional Farming',
      isOrganicCertified: false,
      verificationStatus: 'PENDING' as const,
      farmAddressLine: '7, Palar River Road',
      locality: 'Chengalpattu',
      district: 'Chengalpattu',
      pincode: '603001',
      farmLat: 12.6918,
      farmLng: 79.9756,
      deliveryRadiusKm: 50,
      ratingAvg: 0,
      ratingCount: 0,
      completedOrderCount: 0,
    },
  ];

  const farmerMap = new Map<string, { id: string; userId: string; lat: number; lng: number; locality: string }>();
  for (const f of farmerSeeds) {
    const user = await prisma.user.upsert({
      where: { email: f.email },
      update: { fullName: f.fullName, role: 'FARMER' },
      create: {
        email: f.email,
        phone: f.phone,
        passwordHash: demoPassword,
        fullName: f.fullName,
        role: 'FARMER',
        accountStatus: 'ACTIVE',
        preferredLanguage: 'TA',
        emailVerifiedAt: new Date(),
      },
    });
    const profile = await prisma.farmerProfile.upsert({
      where: { userId: user.id },
      update: {
        farmName: f.farmName,
        verificationStatus: f.verificationStatus,
        verifiedAt: f.verificationStatus === 'APPROVED' ? new Date() : null,
      },
      create: {
        userId: user.id,
        farmName: f.farmName,
        farmNameTa: f.farmNameTa,
        bio: f.bio,
        farmType: f.farmType,
        isOrganicCertified: f.isOrganicCertified,
        certificationNo: f.certificationNo ?? null,
        verificationStatus: f.verificationStatus,
        verifiedAt: f.verificationStatus === 'APPROVED' ? new Date() : null,
        farmAddressLine: f.farmAddressLine,
        locality: f.locality,
        district: f.district,
        state: 'Tamil Nadu',
        pincode: f.pincode,
        farmLat: f.farmLat,
        farmLng: f.farmLng,
        deliveryRadiusKm: f.deliveryRadiusKm,
        offersPickup: true,
        offersDelivery: true,
        ratingAvg: f.ratingAvg,
        ratingCount: f.ratingCount,
        completedOrderCount: f.completedOrderCount,
      },
    });
    farmerMap.set(f.email, { id: profile.id, userId: user.id, lat: f.farmLat, lng: f.farmLng, locality: f.locality });
  }

  // Pending VerificationRequest for Ravi so Admin queue isn't empty
  const pendingFarmer = farmerMap.get('ravi.pending@farm2near.local');
  if (pendingFarmer) {
    const existingReq = await prisma.verificationRequest.findFirst({
      where: { farmerProfileId: pendingFarmer.id },
    });
    if (!existingReq) {
      await prisma.verificationRequest.create({
        data: {
          farmerProfileId: pendingFarmer.id,
          status: 'PENDING',
          docType: 'LAND_PATTA',
          cloudinaryPublicId: 'dev-placeholder/ravi-land-patta-pending',
          mimeType: 'application/pdf',
          bytes: 245760,
        },
      });
    }
  }

  // 4. Wholesalers (3)
  const wholesalerSeeds = [
    {
      email: 'koyambedu.traders@farm2near.local',
      phone: '+919840200001',
      fullName: 'Karthik Meyyappan',
      businessName: 'Koyambedu Fresh Traders',
      businessType: 'WHOLESALER' as const,
      locality: 'Koyambedu',
      district: 'Chennai',
      pincode: '600107',
      lat: 13.0694,
      lng: 80.1948,
      gst: '33AABCK1234F1Z5',
    },
    {
      email: 'tnagar.veggies@farm2near.local',
      phone: '+919840200002',
      fullName: 'Priya Venkatesh',
      businessName: 'T. Nagar Green Mart',
      businessType: 'RETAIL_SHOP' as const,
      locality: 'T. Nagar',
      district: 'Chennai',
      pincode: '600017',
      lat: 13.0418,
      lng: 80.2341,
    },
    {
      email: 'annanagar.kitchen@farm2near.local',
      phone: '+919840200003',
      fullName: 'Suresh Iyer',
      businessName: 'Anna Nagar Organic Pantry',
      businessType: 'RETAIL_SHOP' as const,
      locality: 'Anna Nagar',
      district: 'Chennai',
      pincode: '600040',
      lat: 13.085,
      lng: 80.2101,
    },
  ];

  const wholesalerUsers = [];
  for (const w of wholesalerSeeds) {
    const user = await prisma.user.upsert({
      where: { email: w.email },
      update: { fullName: w.fullName, role: 'WHOLESALER' },
      create: {
        email: w.email,
        phone: w.phone,
        passwordHash: demoPassword,
        fullName: w.fullName,
        role: 'WHOLESALER',
        accountStatus: 'ACTIVE',
        preferredLanguage: 'EN',
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.buyerProfile.upsert({
      where: { userId: user.id },
      update: { businessName: w.businessName, businessType: w.businessType },
      create: {
        userId: user.id,
        businessName: w.businessName,
        businessType: w.businessType,
        gstNumber: w.gst ?? null,
        verificationStatus: 'APPROVED',
        preferredRadiusKm: 30,
      },
    });
    const hasAddr = await prisma.address.findFirst({ where: { userId: user.id, deletedAt: null } });
    if (!hasAddr) {
      await prisma.address.create({
        data: {
          userId: user.id,
          label: 'Shop',
          recipientName: w.fullName,
          phone: w.phone,
          line1: `${w.businessName}, Main Road`,
          locality: w.locality,
          city: 'Chennai',
          district: w.district,
          state: 'Tamil Nadu',
          pincode: w.pincode,
          latitude: w.lat,
          longitude: w.lng,
          isDefault: true,
        },
      });
    }
    wholesalerUsers.push(user);
  }

  // 5. Consumers (3)
  const consumerSeeds = [
    {
      email: 'adyar.home@farm2near.local',
      phone: '+919840300001',
      fullName: 'Divya Raman',
      locality: 'Adyar',
      pincode: '600020',
      lat: 13.0012,
      lng: 80.2565,
    },
    {
      email: 'velachery.home@farm2near.local',
      phone: '+919840300002',
      fullName: 'Arun Prakash',
      locality: 'Velachery',
      pincode: '600042',
      lat: 12.9815,
      lng: 80.218,
    },
    {
      email: 'mylapore.home@farm2near.local',
      phone: '+919840300003',
      fullName: 'Meenakshi Subramanian',
      locality: 'Mylapore',
      pincode: '600004',
      lat: 13.0339,
      lng: 80.2676,
    },
  ];

  const consumerUsers = [];
  for (const c of consumerSeeds) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: { fullName: c.fullName, role: 'CONSUMER' },
      create: {
        email: c.email,
        phone: c.phone,
        passwordHash: demoPassword,
        fullName: c.fullName,
        role: 'CONSUMER',
        accountStatus: 'ACTIVE',
        preferredLanguage: 'EN',
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.buyerProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        businessType: 'HOUSEHOLD',
        preferredRadiusKm: 20,
      },
    });
    const hasAddr = await prisma.address.findFirst({ where: { userId: user.id, deletedAt: null } });
    if (!hasAddr) {
      await prisma.address.create({
        data: {
          userId: user.id,
          label: 'Home',
          recipientName: c.fullName,
          phone: c.phone,
          line1: `12, ${c.locality} 2nd Cross Street`,
          locality: c.locality,
          city: 'Chennai',
          district: 'Chennai',
          state: 'Tamil Nadu',
          pincode: c.pincode,
          latitude: c.lat,
          longitude: c.lng,
          isDefault: true,
        },
      });
    }
    consumerUsers.push(user);
  }

  // 6. Products across all 8 categories (with Tamil & Hindi names + dual B2C/B2B pricing)
  const productSeeds = [
    {
      sku: 'F2N-TOM-01',
      farmerEmail: 'murugan.farm@farm2near.local',
      cat: 'vegetables',
      name: 'Country Tomato (Naatu Thakkali)',
      nameTa: 'நாட்டு தக்காளி',
      nameHi: 'देसी टमाटर',
      description: 'Vine-ripened tangy country tomatoes picked early morning for curries and rasam.',
      unit: 'KG' as const,
      retailPrice: 38,
      wholesalePrice: 28,
      minOrderQty: 20,
      stock: 420,
      grade: 'GRADE_A' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 4,
      featured: true,
      excess: { discountedPrice: 24, availableQty: 80, reason: 'Peak morning harvest — clear surplus within 48h' },
    },
    {
      sku: 'F2N-TOM-02',
      farmerEmail: 'lakshmi.organics@farm2near.local',
      cat: 'vegetables',
      name: 'Hybrid Farm Tomato',
      nameTa: 'பெங்களூர் தக்காளி',
      nameHi: 'हाइब्रिड टमाटर',
      description: 'Firm red tomatoes ideal for salads, sauces, and bulk restaurant kitchens.',
      unit: 'KG' as const,
      retailPrice: 34,
      wholesalePrice: 25,
      minOrderQty: 25,
      stock: 350,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 0,
      expiryDays: 6,
      featured: true,
    },
    {
      sku: 'F2N-ONN-01',
      farmerEmail: 'senthil.fields@farm2near.local',
      cat: 'vegetables',
      name: 'Small Shallot Onion (Sambar Vengayam)',
      nameTa: 'சின்ன வெங்காயம்',
      nameHi: 'छोटा प्याज',
      description: 'Aromatic Tamil Nadu shallots essential for sambar and daily cooking.',
      unit: 'KG' as const,
      retailPrice: 78,
      wholesalePrice: 62,
      minOrderQty: 15,
      stock: 280,
      grade: 'PREMIUM' as const,
      organic: false,
      harvestDaysAgo: 1,
      expiryDays: 21,
      featured: true,
    },
    {
      sku: 'F2N-BRN-01',
      farmerEmail: 'murugan.farm@farm2near.local',
      cat: 'vegetables',
      name: 'Purple Brinjal (Kathirikai)',
      nameTa: 'கத்தரிக்காய்',
      nameHi: 'बैंगन',
      description: 'Tender glossy purple brinjals freshly plucked from Tiruvallur plots.',
      unit: 'KG' as const,
      retailPrice: 44,
      wholesalePrice: 32,
      minOrderQty: 15,
      stock: 190,
      grade: 'GRADE_A' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 4,
      featured: false,
    },
    {
      sku: 'F2N-DRM-01',
      farmerEmail: 'senthil.fields@farm2near.local',
      cat: 'vegetables',
      name: 'Fresh Drumstick (Murungakkai)',
      nameTa: 'முருங்கைக்காய்',
      nameHi: 'सहजन',
      description: 'Fleshy young drumsticks harvested daily in Vandalur.',
      unit: 'KG' as const,
      retailPrice: 65,
      wholesalePrice: 48,
      minOrderQty: 10,
      stock: 140,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 0,
      expiryDays: 5,
      featured: false,
    },
    {
      sku: 'F2N-OKR-01',
      farmerEmail: 'lakshmi.organics@farm2near.local',
      cat: 'vegetables',
      name: 'Tender Ladies Finger (Vendakkai)',
      nameTa: 'வெண்டைக்காய்',
      nameHi: 'भिंडी',
      description: 'Snap-fresh green okra with low seeds and uniform sizing.',
      unit: 'KG' as const,
      retailPrice: 42,
      wholesalePrice: 31,
      minOrderQty: 15,
      stock: 165,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 3,
      featured: true,
    },
    {
      sku: 'F2N-SPN-01',
      farmerEmail: 'lakshmi.organics@farm2near.local',
      cat: 'leafy-vegetables',
      name: 'Arai Keerai (Amaranth Greens)',
      nameTa: 'அரைக்கீரை',
      nameHi: 'चौलाई साग',
      description: 'Dawn-picked pesticide-free amaranth bunches rinsed in borewell water.',
      unit: 'BUNCH' as const,
      retailPrice: 18,
      wholesalePrice: 11,
      minOrderQty: 30,
      stock: 220,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 2,
      featured: true,
      excess: { discountedPrice: 10, availableQty: 45, reason: 'Best enjoyed fresh today — evening clearance' },
    },
    {
      sku: 'F2N-PAL-01',
      farmerEmail: 'anitha.natural@farm2near.local',
      cat: 'leafy-vegetables',
      name: 'Fresh Palak Spinach',
      nameTa: 'பசலைக் கீரை',
      nameHi: 'पालक',
      description: 'Crisp dark-green spinach bundles grown without synthetic sprays.',
      unit: 'BUNCH' as const,
      retailPrice: 20,
      wholesalePrice: 13,
      minOrderQty: 25,
      stock: 180,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 2,
      featured: false,
    },
    {
      sku: 'F2N-COR-01',
      farmerEmail: 'anitha.natural@farm2near.local',
      cat: 'leafy-vegetables',
      name: 'Country Coriander (Kothamalli)',
      nameTa: 'கொத்தமல்லி',
      nameHi: 'धनिया पत्ती',
      description: 'Fragrant native coriander bunches full of essential oils.',
      unit: 'BUNCH' as const,
      retailPrice: 15,
      wholesalePrice: 9,
      minOrderQty: 40,
      stock: 260,
      grade: 'GRADE_A' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 2,
      featured: false,
    },
    {
      sku: 'F2N-BAN-01',
      farmerEmail: 'selvam.orchards@farm2near.local',
      cat: 'fruits',
      name: 'Yelakki Banana (Sirumalai Style)',
      nameTa: 'ஏலக்கி வாழைப்பழம்',
      nameHi: 'इलायची केला',
      description: 'Sweet aromatic small bananas naturally ripened without carbide.',
      unit: 'DOZEN' as const,
      retailPrice: 68,
      wholesalePrice: 52,
      minOrderQty: 10,
      stock: 150,
      grade: 'PREMIUM' as const,
      organic: false,
      harvestDaysAgo: 1,
      expiryDays: 5,
      featured: true,
    },
    {
      sku: 'F2N-GUV-01',
      farmerEmail: 'selvam.orchards@farm2near.local',
      cat: 'fruits',
      name: 'Pink Guava (Koyya Pazham)',
      nameTa: 'கொய்யா பழம்',
      nameHi: 'अमरूद',
      description: 'Juicy orchard guavas rich in vitamin C, crisp or ripe grades available.',
      unit: 'KG' as const,
      retailPrice: 60,
      wholesalePrice: 44,
      minOrderQty: 20,
      stock: 190,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 0,
      expiryDays: 5,
      featured: true,
    },
    {
      sku: 'F2N-MNG-01',
      farmerEmail: 'anitha.natural@farm2near.local',
      cat: 'fruits',
      name: 'Banganapalli Mango',
      nameTa: 'பங்கனப்பள்ளி மாம்பழம்',
      nameHi: 'बंगनपल्ली आम',
      description: 'Naturally hay-ripened golden mangoes directly from farm orchards.',
      unit: 'KG' as const,
      retailPrice: 120,
      wholesalePrice: 92,
      minOrderQty: 15,
      stock: 120,
      grade: 'PREMIUM' as const,
      organic: true,
      harvestDaysAgo: 1,
      expiryDays: 6,
      featured: true,
    },
    {
      sku: 'F2N-RIC-01',
      farmerEmail: 'senthil.fields@farm2near.local',
      cat: 'grains',
      name: 'Ponni Raw Rice (Aged)',
      nameTa: 'பொன்னி பச்சரிசி',
      nameHi: 'पोन्नी चावल',
      description: 'Naturally aged Kaveri-belt Ponni rice milled in small batches.',
      unit: 'KG' as const,
      retailPrice: 64,
      wholesalePrice: 54,
      minOrderQty: 50,
      stock: 1200,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 15,
      expiryDays: 180,
      featured: false,
    },
    {
      sku: 'F2N-MIL-01',
      farmerEmail: 'murugan.farm@farm2near.local',
      cat: 'grains',
      name: 'Foxtail Millet (Thinai)',
      nameTa: 'தினை',
      nameHi: 'कंगनी बाजरा',
      description: 'Unpolished nutrient-rich millet ideal for pongal, dosa, and health foods.',
      unit: 'KG' as const,
      retailPrice: 110,
      wholesalePrice: 88,
      minOrderQty: 25,
      stock: 300,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 10,
      expiryDays: 150,
      featured: false,
    },
    {
      sku: 'F2N-DAL-01',
      farmerEmail: 'senthil.fields@farm2near.local',
      cat: 'pulses',
      name: 'Toor Dal (Thuvaram Paruppu)',
      nameTa: 'துவரம் பருப்பு',
      nameHi: 'अरहर दाल',
      description: 'Unpolished farm-grown split pigeon pea with rich natural aroma.',
      unit: 'KG' as const,
      retailPrice: 148,
      wholesalePrice: 124,
      minOrderQty: 25,
      stock: 500,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 12,
      expiryDays: 180,
      featured: false,
    },
    {
      sku: 'F2N-GRG-01',
      farmerEmail: 'anitha.natural@farm2near.local',
      cat: 'pulses',
      name: 'Green Gram (Pachai Payiru)',
      nameTa: 'பச்சைப் பயறு',
      nameHi: 'मूंग',
      description: 'Whole sprouting-grade green gram grown under natural farming methods.',
      unit: 'KG' as const,
      retailPrice: 132,
      wholesalePrice: 108,
      minOrderQty: 20,
      stock: 260,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 9,
      expiryDays: 180,
      featured: false,
    },
    {
      sku: 'F2N-TUR-01',
      farmerEmail: 'anitha.natural@farm2near.local',
      cat: 'spices',
      name: 'Fresh Turmeric Rhizome (Manjal)',
      nameTa: 'பச்சை மஞ்சள்',
      nameHi: 'कच्ची हल्दी',
      description: 'High-curcumin aromatic fresh turmeric roots harvested in small lots.',
      unit: 'KG' as const,
      retailPrice: 160,
      wholesalePrice: 128,
      minOrderQty: 10,
      stock: 110,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 2,
      expiryDays: 30,
      featured: false,
    },
    {
      sku: 'F2N-CHL-01',
      farmerEmail: 'selvam.orchards@farm2near.local',
      cat: 'spices',
      name: 'Green Chilli (Pachai Milagai)',
      nameTa: 'பச்சை மிளகாய்',
      nameHi: 'हरी मिर्च',
      description: 'Crisp medium-hot green chillies freshly harvested for kitchens & eateries.',
      unit: 'KG' as const,
      retailPrice: 54,
      wholesalePrice: 40,
      minOrderQty: 10,
      stock: 145,
      grade: 'GRADE_A' as const,
      organic: false,
      harvestDaysAgo: 0,
      expiryDays: 5,
      featured: false,
    },
    {
      sku: 'F2N-ORG-01',
      farmerEmail: 'lakshmi.organics@farm2near.local',
      cat: 'organic-produce',
      name: 'Organic Country Carrot & Beans Box',
      nameTa: 'இயற்கை கேரட் பீன்ஸ் பெட்டி',
      nameHi: 'जैविक गाजर बीन्स बॉक्स',
      description: 'Curated weekly farm box of certified organic root & pod vegetables.',
      unit: 'CRATE' as const,
      retailPrice: 280,
      wholesalePrice: 215,
      minOrderQty: 5,
      stock: 65,
      grade: 'ORGANIC_CERTIFIED' as const,
      organic: true,
      harvestDaysAgo: 0,
      expiryDays: 5,
      featured: true,
    },
    {
      sku: 'F2N-COC-01',
      farmerEmail: 'selvam.orchards@farm2near.local',
      cat: 'other',
      name: 'Tender Coconut (Elaneer)',
      nameTa: 'இளநீர்',
      nameHi: 'कच्चा नारियल',
      description: 'Sweet coastal-variety tender coconuts cut fresh before dispatch.',
      unit: 'PIECE' as const,
      retailPrice: 42,
      wholesalePrice: 30,
      minOrderQty: 25,
      stock: 300,
      grade: 'STANDARD' as const,
      organic: false,
      harvestDaysAgo: 0,
      expiryDays: 7,
      featured: true,
    },
  ];

  const createdProducts = new Map<string, string>();
  for (const ps of productSeeds) {
    const farmer = farmerMap.get(ps.farmerEmail)!;
    const categoryId = categoryMap.get(ps.cat)!;
    let existing = await prisma.product.findFirst({ where: { sku: ps.sku } });
    if (!existing) {
      existing = await prisma.product.create({
        data: {
          sku: ps.sku,
          farmerId: farmer.id,
          categoryId,
          name: ps.name,
          nameTa: ps.nameTa,
          nameHi: ps.nameHi,
          description: ps.description,
          listingMode: 'BOTH',
          unit: ps.unit,
          retailPrice: ps.retailPrice,
          wholesalePrice: ps.wholesalePrice,
          minOrderQty: ps.minOrderQty,
          retailMinQty: ps.unit === 'PIECE' || ps.unit === 'BUNCH' || ps.unit === 'DOZEN' || ps.unit === 'CRATE' ? 1 : 0.5,
          retailStepQty: ps.unit === 'PIECE' || ps.unit === 'BUNCH' || ps.unit === 'DOZEN' || ps.unit === 'CRATE' ? 1 : 0.5,
          qualityGrade: ps.grade,
          isOrganic: ps.organic,
          harvestDate: daysAgo(ps.harvestDaysAgo),
          shelfLifeDays: ps.expiryDays,
          expiryDate: daysFromNow(ps.expiryDays),
          originLocality: farmer.locality,
          originLat: farmer.lat,
          originLng: farmer.lng,
          status: 'ACTIVE',
          isFeatured: ps.featured,
          inventory: {
            create: {
              availableQty: ps.stock,
              reservedQty: 0,
              lowStockThreshold: Math.min(20, Math.round(ps.stock * 0.15)),
              lastRestockedAt: new Date(),
            },
          },
        },
      });
    }
    createdProducts.set(ps.sku, existing.id);

    if (ps.excess) {
      const hasAlert = await prisma.excessProduceAlert.findFirst({
        where: { productId: existing.id, isActive: true },
      });
      if (!hasAlert) {
        await prisma.excessProduceAlert.create({
          data: {
            productId: existing.id,
            farmerId: farmer.id,
            discountedPrice: ps.excess.discountedPrice,
            availableQty: ps.excess.availableQty,
            expiresAt: daysFromNow(2),
            reason: ps.excess.reason,
            isActive: true,
          },
        });
      }
    }
  }

  // 7. 30-day MarketPriceHistory — strictly separated INDICATIVE_MARKET series
  const vegCatId = categoryMap.get('vegetables')!;
  const fruitCatId = categoryMap.get('fruits')!;
  const priceSeries = [
    { cropKey: 'tomato-local', catId: vegCatId, base: 34, label: 'Indicative Chennai Mandi Feed (Demo)' },
    { cropKey: 'shallot-onion', catId: vegCatId, base: 72, label: 'Indicative Chennai Mandi Feed (Demo)' },
    { cropKey: 'yelakki-banana', catId: fruitCatId, base: 62, label: 'Indicative Chennai Mandi Feed (Demo)' },
  ];
  for (const series of priceSeries) {
    for (let i = 29; i >= 0; i--) {
      const date = daysAgo(i);
      const wave = Math.sin(i / 4) * 4;
      const avg = Math.round((series.base + wave) * 100) / 100;
      await prisma.marketPriceHistory.upsert({
        where: {
          cropKey_district_sourceType_recordedDate: {
            cropKey: series.cropKey,
            district: 'Chennai',
            sourceType: 'INDICATIVE_MARKET',
            recordedDate: date,
          },
        },
        update: {},
        create: {
          categoryId: series.catId,
          cropKey: series.cropKey,
          district: 'Chennai',
          unit: series.cropKey === 'yelakki-banana' ? 'DOZEN' : 'KG',
          minPrice: Math.max(1, avg - 4),
          maxPrice: avg + 5,
          avgPrice: avg,
          sourceType: 'INDICATIVE_MARKET',
          sampleSize: 12,
          recordedDate: date,
          sourceLabel: series.label,
        },
      });
    }
  }

  // 8. Sample ContactMessage & Welcome Notification for Admin
  const contactCount = await prisma.contactMessage.count();
  if (contactCount === 0) {
    await prisma.contactMessage.create({
      data: {
        name: 'Ramesh Nair',
        email: 'ramesh.nair@example.local',
        phone: '+919840999001',
        subject: 'Bulk supply inquiry for Adyar hostel kitchen',
        message: 'Looking for 150 kg vegetables weekly directly from verified farms near South Chennai.',
        status: 'NEW',
      },
    });
  }

  console.log(
    `Seed complete: ${categoryMap.size} categories, ${farmerMap.size} farmers, ${wholesalerUsers.length} wholesalers, ${consumerUsers.length} consumers, ${createdProducts.size} products.`,
  );
  console.log('Dev demo logins (non-production only):');
  console.log('  Admin:      admin@farm2near.local (SEED_ADMIN_PASSWORD env or dev fallback)');
  console.log('  Farmer:     murugan.farm@farm2near.local / Farm2Near@2026');
  console.log('  Wholesaler: koyambedu.traders@farm2near.local / Farm2Near@2026');
  console.log('  Consumer:   adyar.home@farm2near.local / Farm2Near@2026');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
