import {
  AppMode,
  AssetType,
  ClaimantRiskLevel,
  MonetizationStatus,
  PrismaClient,
} from "@prisma/client";

const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);

export const SANDBOX_SCENARIOS = {
  FALSE_CONTENT_ID: {
    targetExternalVideoId: "vid_lg_001",
    summary:
      "Klaim Content ID masuk pada menit 04:10–04:26 untuk audio 'Midnight Neon Pulse' oleh Apex Global Rights Collect.",
    monetizationStatus: MonetizationStatus.CLAIMED,
    rawPayloadJson: {
      sourceEmailSubject:
        "[YouTube] A copyright claim was created on your video: Bedah Akhir Film 'Kota Tanpa Bayangan'",
      claimId: "CID-SIM-99201",
      claimantName: "Apex Global Rights Collect",
      claimedAsset: "Midnight Neon Pulse",
      timestampStartSec: 250,
      timestampEndSec: 266,
      policyApplied: "MONETIZE_BY_CLAIMANT",
    },
  },
  YELLOW_DOLLAR: {
    targetExternalVideoId: "vid_lg_002",
    summary:
      "Status monetisasi berubah menjadi Limited Ads (Dolar Kuning) 7 jam setelah rilis akibat deteksi kata sensitif pada judul, tag, dan 30 detik awal.",
    monetizationStatus: MonetizationStatus.YELLOW,
    rawPayloadJson: {
      sourceAlert: "YOUTUBE_AD_SUITABILITY_LIMITED",
      detectedReason:
        "Sensitive events / graphic violence keywords detected in title, tags, and intro transcript",
      currentTitle:
        "Kisah Nyata Kasus Pembunuhan Sadis di Balik Film Dokumenter 'Arsip 1998'",
      currentTags: [
        "pembunuhan sadis",
        "kasus kriminal",
        "darah",
        "dokumenter arsip 1998",
        "review dokumenter",
      ],
    },
  },
  FAST_REUPLOADER: {
    targetExternalVideoId: "vid_lg_003",
    summary:
      "Terdeteksi unggahan ulang ilegal oleh kanal 'ReUpload Film Viral 24Jam' dengan kemiripan transkrip 89%, mencuri estimasi 35% trafik pencarian.",
    monetizationStatus: MonetizationStatus.GREEN,
    rawPayloadJson: {
      suspectChannelName: "ReUpload Film Viral 24Jam",
      suspectVideoId: "SIM_REUPLOAD_991",
      suspectVideoRef: "youtube-sandbox://watch?v=SIM_REUPLOAD_991",
      suspectTitle:
        "FULL! Kenapa Film Indie Indonesia Kalahkan Blockbuster (Reupload)",
      uploadedHoursAfterOriginal: 2,
      suspectViewsCount: 18400,
      transcriptSimilarityPercent: 89,
      matchedSegmentRange: "00:00–03:45",
    },
  },
} as const;

export async function resetSandboxDatabase(db: PrismaClient) {
  // Hapus channel sandbox lama (cascade otomatis ke videos, licenses, incidents, traces, auditLogs)
  await db.channel.deleteMany({
    where: { externalChannelId: "UC_SENTINEL_LAYARGELAP_01" },
  });

  // 1. Seed Channel & 3 Video Golden 48 Hours + 5 Lisensi Vault
  const channel = await db.channel.create({
    data: {
      externalChannelId: "UC_SENTINEL_LAYARGELAP_01",
      name: "Layar Gelap ID",
      niche: "Analisis Film & Dokumenter Pop-Culture",
      subscribersCount: 185400,
      isMonetized: true,
      defaultRpmIdr: 18500,
      mode: AppMode.SANDBOX,
      videos: {
        create: [
          {
            externalVideoId: "vid_lg_001",
            title:
              "Bedah Akhir Film 'Kota Tanpa Bayangan' — Detail Tersembunyi yang Bikin Merinding",
            description:
              "Analisis sinematografi dan teori ending film indie Kota Tanpa Bayangan. Musik latar berlisensi resmi Epidemic Sound.",
            tags: [
              "bedah film",
              "kota tanpa bayangan",
              "analisis ending",
              "film indie indonesia",
              "review film",
            ],
            publishedAt: hoursAgo(4),
            viewsCount: 42500,
            viewsPerHour: 10600,
            monetizationStatus: MonetizationStatus.GREEN,
            mode: AppMode.SANDBOX,
            transcriptJson: [
              {
                startSec: 0,
                endSec: 30,
                text: "Halo semuanya, di video kali ini kita bakal membedah detail tersembunyi di babak akhir film Kota Tanpa Bayangan yang banyak dilewatkan penonton bioskop.",
              },
              {
                startSec: 245,
                endSec: 270,
                text: "Perhatikan pencahayaan neon biru di adegan stasiun menit ini. Dengan iringan musik latar Midnight Neon Pulse yang kami pasang, atmosfer kesepian karakter utamanya makin terasa kuat.",
              },
              {
                startSec: 510,
                endSec: 540,
                text: "Secara keseluruhan, penyutradaraan film ini berhasil memanfaatkan simbolisme visual tanpa perlu dialog berlebihan.",
              },
            ],
          },
          {
            externalVideoId: "vid_lg_002",
            title:
              "Kisah Nyata Kasus Pembunuhan Sadis di Balik Film Dokumenter 'Arsip 1998'",
            description:
              "Mengupas metode investigasi jurnalisme dan bagaimana sutradara mengangkat tragedi sejarah serta kasus kriminal berdarah menjadi film dokumenter edukatif.",
            tags: [
              "pembunuhan sadis",
              "kasus kriminal",
              "darah",
              "dokumenter arsip 1998",
              "review dokumenter",
            ],
            publishedAt: hoursAgo(7),
            viewsCount: 31200,
            viewsPerHour: 6800,
            monetizationStatus: MonetizationStatus.GREEN,
            mode: AppMode.SANDBOX,
            transcriptJson: [
              {
                startSec: 0,
                endSec: 28,
                text: "Film dokumenter Arsip 1998 dibuka dengan rekonstruksi kasus pembunuhan sadis dan jejak darah di lokasi kejadian yang sempat menggemparkan media lokal.",
              },
              {
                startSec: 29,
                endSec: 65,
                text: "Namun fokus utama analisis kita hari ini adalah teknik penceritaan arsip, etika jurnalisme investigasi, dan bagaimana film dokumenter menyajikan konteks sejarah secara berimbang.",
              },
            ],
          },
          {
            externalVideoId: "vid_lg_003",
            title:
              "Kenapa Film Indie Indonesia Mulai Mengalahkan Dominasi Blockbuster?",
            description:
              "Data tren penonton, distribusi festival, dan strategi cerita sineas independen Indonesia dalam 3 tahun terakhir.",
            tags: [
              "film indie",
              "industri film",
              "bioskop indonesia",
              "video essay",
              "box office",
            ],
            publishedAt: hoursAgo(14),
            viewsCount: 58900,
            viewsPerHour: 5400,
            monetizationStatus: MonetizationStatus.GREEN,
            mode: AppMode.SANDBOX,
            transcriptJson: [
              {
                startSec: 0,
                endSec: 35,
                text: "Dalam tiga tahun terakhir, fenomena menarik terjadi di layar lebar lokal: film indie berbudget terbatas justru memicu diskusi lebih panjang dibanding judul blockbuster.",
              },
              {
                startSec: 180,
                endSec: 225,
                text: "Ada tiga faktor utamanya: kedekatan isu sosial, kebebasan eksperimen genre, dan distribusi komunitas yang organik di media sosial.",
              },
            ],
          },
        ],
      },
      licenses: {
        create: [
          {
            assetTitle: "Midnight Neon Pulse",
            artistOrCreator: "Synthwave Collective",
            provider: "Epidemic Sound",
            licenseCode: "LIC-ES-2026-8841",
            assetType: AssetType.AUDIO,
            validFrom: new Date("2026-01-01T00:00:00Z"),
            validUntil: new Date("2027-12-31T23:59:59Z"),
            certificateUrl: "/certificates/LIC-ES-2026-8841.pdf",
            notes: "Commercial YouTube Monetization Cleared — Channel Layar Gelap ID",
          },
          {
            assetTitle: "Rainy Jakarta Lo-Fi",
            artistOrCreator: "Kopi Sore Beats",
            provider: "Artlist",
            licenseCode: "LIC-AL-2026-3319",
            assetType: AssetType.AUDIO,
            validFrom: new Date("2026-03-01T00:00:00Z"),
            validUntil: new Date("2027-06-30T23:59:59Z"),
            certificateUrl: "/certificates/LIC-AL-2026-3319.pdf",
            notes: "Pro Creator Annual License",
          },
          {
            assetTitle: "Cinematic Tension Risers Pack",
            artistOrCreator: "Nordic Foley Lab",
            provider: "Epidemic Sound",
            licenseCode: "LIC-ES-2026-7712",
            assetType: AssetType.SFX,
            validFrom: new Date("2026-01-01T00:00:00Z"),
            validUntil: new Date("2027-12-31T23:59:59Z"),
            certificateUrl: "/certificates/LIC-ES-2026-7712.pdf",
            notes: "SFX Pack cleared for worldwide distribution",
          },
          {
            assetTitle: "4K Vintage Film Projector B-Roll",
            artistOrCreator: "Analog Archive Studio",
            provider: "Storyblocks",
            licenseCode: "LIC-SB-2026-1094",
            assetType: AssetType.FOOTAGE,
            validFrom: new Date("2026-02-15T00:00:00Z"),
            validUntil: new Date("2027-09-15T23:59:59Z"),
            certificateUrl: "/certificates/LIC-SB-2026-1094.pdf",
            notes: "Royalty-free B-roll footage",
          },
          {
            assetTitle: "Public Domain 1950s Newsreel Excerpt",
            artistOrCreator: "Open Cinema Archive",
            provider: "Internet Archive (CC0)",
            licenseCode: "LIC-CC-2025-0042",
            assetType: AssetType.FOOTAGE,
            validFrom: new Date("2025-01-01T00:00:00Z"),
            validUntil: null,
            certificateUrl: "/certificates/LIC-CC-2025-0042.pdf",
            notes: "CC0 1.0 Universal Public Domain Dedication",
          },
        ],
      },
    },
    include: { videos: true, licenses: true },
  });

  // 2. Upsert Claimant Watchlist
  const claimants = [
    {
      claimantName: "Apex Global Rights Collect",
      riskLevel: ClaimantRiskLevel.KNOWN_TROLL,
      falseClaimRate: 78,
      totalReports: 142,
      notes:
        "Sering mengajukan klaim Content ID otomatis terhadap katalog musik synthwave bebas royalti (Epidemic Sound / Artlist) dan melepas klaim begitu bukti lisensi dilampirkan.",
    },
    {
      claimantName: "Nusantara Film Syndicate",
      riskLevel: ClaimantRiskLevel.TRUSTED,
      falseClaimRate: 4,
      totalReports: 19,
      notes:
        "Distributor film resmi. Disarankan verifikasi ketat atau opsi Safe Trim sebelum mengajukan sengketa.",
    },
    {
      claimantName: "Vortex Media Aggregator",
      riskLevel: ClaimantRiskLevel.SUSPICIOUS,
      falseClaimRate: 52,
      totalReports: 67,
      notes:
        "Kerap mengklaim klip review berdurasi 5-10 detik yang sebenarnya memenuhi kriteria kritik/ulasan (Fair Use).",
    },
  ];

  for (const c of claimants) {
    await db.claimantRegistry.upsert({
      where: { claimantName: c.claimantName },
      update: c,
      create: c,
    });
  }

  return channel;
}