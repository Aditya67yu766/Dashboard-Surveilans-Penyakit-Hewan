import { CalendarClock, Clock3, Info } from "lucide-react";
import type { AutomaticRecommendations } from "@/lib/investigations";

export function RecommendationLists({ recommendations }: { recommendations: AutomaticRecommendations }) {
  return (
    <div className="recommendation-grid">
      <section className="recommendation-card recommendation-card-immediate">
        <div className="recommendation-head">
          <span className="recommendation-icon"><Clock3 size={16} /></span>
          <div className="recommendation-heading">
            <h4>Tindakan segera</h4>
            <p>Jangka pendek · prioritaskan hari ini</p>
          </div>
          <span className="recommendation-count">{recommendations.shortTerm.length}</span>
        </div>
        <ol className="recommendation-list">
          {recommendations.shortTerm.map((item, index) => (
            <li key={`${index}-${item}`}>
              <span className="recommendation-number" aria-hidden="true">{index + 1}</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="recommendation-card recommendation-card-longterm">
        <div className="recommendation-head">
          <span className="recommendation-icon"><CalendarClock size={16} /></span>
          <div className="recommendation-heading">
            <h4>Tindak lanjut</h4>
            <p>Jangka panjang · pemantauan & penguatan</p>
          </div>
          <span className="recommendation-count">{recommendations.longTerm.length}</span>
        </div>
        <ol className="recommendation-list">
          {recommendations.longTerm.map((item, index) => (
            <li key={`${index}-${item}`}>
              <span className="recommendation-number" aria-hidden="true">{index + 1}</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="recommendation-basis"><Info size={13} /> <span>{recommendations.basis}</span></p>
    </div>
  );
}
