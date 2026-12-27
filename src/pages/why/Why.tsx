import type { RichText, WhyPoint } from "@/data/types.ts";
import { data, meta, textOf } from "@/data/why.ts";
import { preloadFonts } from "@/lib/fonts.ts";
import { FULL_NIGHT } from "@/lib/moon.ts";
import { PageHead, usePage } from "@/lib/page.tsx";
import { useSky } from "@/lib/sky.ts";
import { TextPage } from "@/ui/TextPage.tsx";

export function Why() {
  preloadFonts("light", "italic", "medium", "regular");
  const h1 = usePage();

  useSky({ dim: 0.75, night: FULL_NIGHT });

  return (
    <TextPage>
      <PageHead name={meta.title} />
      <p className="enter text-center text-lead text-muted italic">
        {meta.description}
      </p>

      <h1
        ref={h1}
        tabIndex={-1}
        className="mt-16 text-title font-light tracking-tight"
      >
        {meta.title}
      </h1>

      <div className="mt-8 space-y-6">
        {data.opening.map((line, i) => (
          <p
            key={textOf(line)}
            className="enter text-lead leading-relaxed"
            style={{ "--at": `${200 + i * 100}ms` }}
          >
            <Rich text={line} />
          </p>
        ))}
      </div>

      {data.sections.map((section) => (
        <section key={section.title} className="relative mt-24 md:mt-32">
          <h2 className="max-w-xl text-title font-light tracking-tight">
            {section.title}
          </h2>
          <p className="mt-4 text-body text-muted">
            <Rich text={section.intro} />
          </p>

          <div className="mt-12 space-y-14">
            {section.concepts.map((concept) => (
              <article key={concept.title} className="reveal">
                <h3 className="text-lead font-medium">{concept.title}</h3>
                <div className="mt-4 space-y-4">
                  {concept.explanation.map((item) =>
                    "label" in item ? (
                      <LabeledPoint key={item.label} point={item} />
                    ) : (
                      <p key={textOf(item)} className="text-body text-muted">
                        <Rich text={item} />
                      </p>
                    ),
                  )}
                </div>
              </article>
            ))}
          </div>

          <p className="reveal-fade mt-14 text-center text-lead text-muted italic">
            <Rich text={section.outro} />
          </p>
        </section>
      ))}

      <div className="mt-28 space-y-6 md:mt-36">
        {data.closing.map((line) => (
          <p key={textOf(line)} className="reveal text-lead leading-relaxed">
            <Rich text={line} />
          </p>
        ))}
      </div>

      <p className="mt-24 border-t border-border/60 pt-6 text-center text-caption text-muted italic">
        {meta.footer}
      </p>
    </TextPage>
  );
}

function Rich({ text }: { text: RichText }) {
  return text.map((span, i) =>
    span.strong ? (
      <strong key={i} className="font-medium text-foreground">
        {span.text}
      </strong>
    ) : (
      span.text
    ),
  );
}

function LabeledPoint({ point }: { point: WhyPoint }) {
  return (
    <p className="text-body text-muted">
      <strong className="font-medium text-foreground">{point.label}: </strong>
      <Rich text={point.text} />
    </p>
  );
}

export default Why;
