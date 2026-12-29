import { CARDS, type Card } from './data';
import styles from './cheatsheet.module.css';

// One card: a heading and a two column table, the key in mono and the value
// in words (or mono, where the card says so). Server rendered; nothing moves.
function CardView({ card }: { card: Card }) {
  const titleId = `${card.id}-title`;
  return (
    <section id={card.id} className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        {card.title}
      </h2>
      <table className={card.mono ? `${styles.table} ${styles.mono}` : styles.table}>
        {card.columns ? (
          <thead>
            <tr>
              <th scope="col">{card.columns[0]}</th>
              <th scope="col">{card.columns[1]}</th>
            </tr>
          </thead>
        ) : null}
        <tbody>
          {card.rows.map((r) => (
            <tr key={r.k}>
              <th scope="row" className={styles.k}>
                {r.k}
              </th>
              <td className={styles.v}>
                {r.v}
                {r.sub ? <span className={styles.sub}>{r.sub}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {card.note ? <p className={styles.note}>{card.note}</p> : null}
    </section>
  );
}

export default function Sheet() {
  return (
    <div className={styles.sheet}>
      {CARDS.map((c) => (
        <CardView key={c.id} card={c} />
      ))}
    </div>
  );
}
