import Link from "next/link";
import { pageMeta, breadcrumbJsonLd } from "@/lib/seo";
import { SALON, SITE_URL } from "@/lib/salon";
import JsonLd from "@/components/JsonLd";

// 求人条件の唯一の情報源。エンゲージ・Indeed・エアワークの掲載とそろえて直すこと。
const JOB = {
  title: "美容師（白髪染め・ヘアカラー専任）パート・アルバイト",
  wageWeekday: 1400,
  wageHoliday: 1450,
  datePosted: "2026-12-19",
  // Googleしごと検索は期限切れの求人を表示しない。掲載を続けるときはこの日付を延ばす。
  validThrough: "2027-06-30T23:59:59+09:00",
};

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;

export const metadata = pageMeta(
  "/recruit",
  `美容師パート求人｜時給${yen(JOB.wageWeekday)}〜・鶴見駅徒歩4分の白髪染め専門店 キレイ鶴見店`,
  `横浜市鶴見区・鶴見駅徒歩4分の白髪染め専門店キレイ鶴見店で美容師パートを募集。時給${yen(JOB.wageWeekday)}（土日祝${yen(JOB.wageHoliday)}）、交通費支給。カット・パーマなしのカラー専任、週1日・3時間からOK、ブランク・主婦・ダブルワーク歓迎。`
);

const ROWS: [string, string][] = [
  ["職種", JOB.title],
  ["給与", `時給${yen(JOB.wageWeekday)}（土日祝は${yen(JOB.wageHoliday)}）／交通費支給／試用期間3ヶ月（条件は本採用と同じ）`],
  ["仕事内容", "白髪染めのカウンセリング・塗布、シャンプー（自動シャンプー台）、受付、ヘアケア商品のご案内。カット・パーマはありません"],
  ["勤務時間", "10:00〜18:00の間で3時間〜（例：10:00〜16:00／10:00〜18:00）"],
  ["勤務日数", "週1日〜（相談OK）。土日祝のみの勤務もOK"],
  ["体制", "1日2人体制。お客様は交互に担当するので休憩が取りやすい"],
  ["応募資格", "美容師免許をお持ちの方（経験・ブランク不問）"],
  ["待遇", "交通費支給・雇用保険・服装自由"],
  ["対象", "ブランク・主婦・ダブルワーク歓迎"],
  ["勤務地", `${SALON.address}（${SALON.access}）`],
];

const FAQ: [string, string][] = [
  ["カットができなくても働けますか？", "はい。白髪染め専門店のため、カット・パーマはありません。カラーの施術とシャンプーが中心です。"],
  ["ブランクがあっても大丈夫ですか？", "大丈夫です。美容師免許があれば、経験年数やブランクの長さは問いません。"],
  ["1日何時間から働けますか？", "10:00〜18:00の間で、1日3時間から勤務できます。週1日からOKです。"],
  ["時給はいくらですか？", `平日は時給${yen(JOB.wageWeekday)}、土日祝は時給${yen(JOB.wageHoliday)}です。交通費も支給します。`],
];

function jobPostingJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: JOB.title,
    description:
      "<p>横浜市鶴見区・鶴見駅徒歩4分の白髪染め専門店「キレイ鶴見店」で、ヘアカラー専任の美容師（パート・アルバイト）を募集します。</p>" +
      "<p>【仕事内容】白髪染めのカウンセリング・塗布、シャンプー（自動シャンプー台）、受付、ヘアケア商品のご案内。カット・パーマはありません。</p>" +
      `<p>【給与】時給${yen(JOB.wageWeekday)}（土日祝は${yen(JOB.wageHoliday)}）、交通費支給。試用期間3ヶ月（条件は本採用と同じ）。</p>` +
      "<p>【勤務時間】10:00〜18:00の間で3時間〜、週1日〜。土日祝のみもOK。</p>" +
      "<p>【応募資格】美容師免許必須。経験・ブランク不問。主婦・ダブルワーク歓迎。</p>" +
      "<p>【待遇】交通費支給、雇用保険、服装自由。</p>",
    identifier: { "@type": "PropertyValue", name: SALON.name, value: "kirei-tsurumi-colorist-pt" },
    datePosted: JOB.datePosted,
    validThrough: JOB.validThrough,
    employmentType: "PART_TIME",
    hiringOrganization: {
      "@type": "Organization",
      name: SALON.fullName,
      sameAs: SITE_URL,
      logo: `${SITE_URL}/images/salon-exterior.jpg`,
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        postalCode: SALON.postalCode,
        addressRegion: SALON.region,
        addressLocality: SALON.locality,
        streetAddress: SALON.street,
        addressCountry: "JP",
      },
    },
    baseSalary: {
      "@type": "MonetaryAmount",
      currency: "JPY",
      value: { "@type": "QuantitativeValue", minValue: JOB.wageWeekday, maxValue: JOB.wageHoliday, unitText: "HOUR" },
    },
    qualifications: "美容師免許",
    jobBenefits: "交通費支給、雇用保険、服装自由",
    experienceRequirements: { "@type": "OccupationalExperienceRequirements", monthsOfExperience: 0 },
    workHours: "10:00〜18:00の間で3時間〜（シフト制）",
    industry: "美容業（ヘアカラー専門店）",
    occupationalCategory: "美容師",
    directApply: false,
  };
}

function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

export default function RecruitPage() {
  return (
    <div style={{ maxWidth:"800px", margin:"0 auto", padding:"3rem 1rem" }}>
      <JsonLd data={breadcrumbJsonLd([{ name:"ホーム", path:"/" }, { name:"スタッフ募集", path:"/recruit" }])} />
      <JsonLd data={jobPostingJsonLd()} />
      <JsonLd data={faqJsonLd()} />
      <h1 style={{ fontFamily:"serif", fontSize:"1.8rem", color:"#3a2428", marginBottom:"0.5rem" }}>美容師パート募集（白髪染め専門・カラー専任）</h1>
      <p style={{ color:"#7a5a60", fontSize:"0.9rem", marginBottom:"1.5rem" }}>あなたらしい働き方を、鶴見の街で。鶴見駅徒歩4分。</p>
      <div style={{ display:"flex", gap:"0.75rem", flexWrap:"wrap", marginBottom:"2.5rem" }}>
        {[`時給${yen(JOB.wageWeekday)}〜`, `土日祝${yen(JOB.wageHoliday)}`, "カット・パーマなし", "週1日・3時間〜", "ブランクOK"].map((t) => (
          <span key={t} style={{ background:"#3a2428", color:"#fff", borderRadius:"20px", padding:"6px 14px", fontSize:"0.85rem" }}>{t}</span>
        ))}
      </div>
      <div style={{ background:"#f9f0f2", borderRadius:"12px", padding:"2rem", marginBottom:"2rem" }}>
        <h2 style={{ fontFamily:"serif", fontSize:"1.2rem", color:"#5C3A45", marginBottom:"1.5rem" }}>募集要項</h2>
        <table style={{ width:"100%", borderCollapse:"collapse" }}>
          <tbody>
            {ROWS.map(([l,v]) => (
              <tr key={l} style={{ borderBottom:"1px solid #e8ddd8" }}>
                <th scope="row" style={{ padding:"12px 0", fontSize:"0.85rem", color:"#999", width:"130px", textAlign:"left", fontWeight:"normal", verticalAlign:"top" }}>{l}</th>
                <td style={{ padding:"12px 0", fontSize:"0.9rem", color:"#3a2428" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginBottom:"2rem" }}>
        <h2 style={{ fontFamily:"serif", fontSize:"1.2rem", color:"#5C3A45", marginBottom:"1rem" }}>よくある質問</h2>
        {FAQ.map(([q,a]) => (
          <div key={q} style={{ borderBottom:"1px solid #e8ddd8", padding:"12px 0" }}>
            <h3 style={{ fontSize:"0.95rem", color:"#3a2428", marginBottom:"0.4rem" }}>Q. {q}</h3>
            <p style={{ fontSize:"0.9rem", color:"#5a4448", margin:0 }}>A. {a}</p>
          </div>
        ))}
      </div>
      <div style={{ background:"#3a2428", color:"#fff", borderRadius:"12px", padding:"2rem", textAlign:"center" }}>
        <h2 style={{ fontFamily:"serif", fontSize:"1.1rem", marginBottom:"1rem" }}>応募・お問い合わせ</h2>
        <a href={SALON.recruit} target="_blank" rel="noopener" style={{ border:"1px solid #c8b0b8", color:"#fff", padding:"10px 24px", borderRadius:"20px", fontSize:"0.85rem", textDecoration:"none" }}>
          採用ページ（エンゲージ）で応募する
        </a>
        <p style={{ fontSize:"0.8rem", color:"rgba(255,255,255,0.6)", marginTop:"1rem" }}>
          ご質問は<Link href="/contact" style={{ color:"#fff" }}>お問い合わせ</Link>からどうぞ。勤務地：{SALON.address}（{SALON.accessShort}）
        </p>
      </div>
    </div>
  );
}
