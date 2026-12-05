import styles from './BrandLogo.module.css'

export function BrandLogo({ className = '' }: { className?: string }) {
  return <span className={`${styles.logo} ${className}`}>
    <img src="/logo/logo-original.png" alt="Virtuve un Skapis — Mēbeļu ražošana" width={433} height={160}/>
    <svg className={styles.mark} viewBox="0 0 433 160" aria-hidden="true">
      <g transform="translate(2 10) scale(.83 .86)" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M18 154V57L68 8l52 51v95H41V13l51 50v43"/>
        <path d="M58 154v-35h21v35"/>
      </g>
      <path d="M119 24v112" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".8"/>
    </svg>
    <span className={styles.tagline} aria-hidden="true"/>
  </span>
}
