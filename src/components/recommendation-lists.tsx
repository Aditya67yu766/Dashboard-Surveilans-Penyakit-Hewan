import type { AutomaticRecommendations } from "@/lib/investigations";

export function RecommendationLists({ recommendations }: { recommendations: AutomaticRecommendations }) {
  return (
    <div className="recommendation-grid">
      <section>
        <h4>Tindakan segera / jangka pendek</h4>
        <ol>
          {recommendations.shortTerm.map((item) => <li key={item}>{item}</li>)}
        </ol>
      </section>
      <section>
        <h4>Tindak lanjut jangka panjang</h4>
        <ol>
          {recommendations.longTerm.map((item) => <li key={item}>{item}</li>)}
        </ol>
      </section>
      <p className="field-hint">{recommendations.basis}</p>
    </div>
  );
}
