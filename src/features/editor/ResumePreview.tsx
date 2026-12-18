import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';
import { projectResume } from '@/domain/services/visible-resume';
import { usePhoto } from '../pdf/usePhoto';

export default function ResumePreview({
  profile,
  version,
}: {
  profile: ResumeProfile;
  version: ResumeVersion;
}) {
  const { blocks, photoId } = projectResume(profile, version);
  const photo = usePhoto(profile.id, photoId);
  const classic = version.templateId === 'harvard-classic';
  return (
    <article
      aria-label="Vista previa del currículum"
      style={{
        fontFamily: classic ? 'var(--font-serif)' : 'var(--font-sans)',
        color: '#171717',
        lineHeight: 1.55,
        fontSize: '0.9rem',
      }}
    >
      {blocks.map(({ key, title, entries }, index) => {
        const personal = key === 'personalInfo';
        return (
          <section
            key={key + index}
            style={{
              marginTop: index ? '1rem' : 0,
              textAlign: personal && classic ? 'center' : 'left',
              borderBottom: personal ? '1px solid #555' : undefined,
              paddingBottom: personal ? '0.75rem' : 0,
            }}
          >
            {personal && photo && (
              <img src={photo} alt="" style={{ width: '4rem', margin: classic ? 'auto' : '0' }} />
            )}
            {title && (
              <h2
                style={{
                  margin: '0 0 0.4rem',
                  textTransform: classic ? 'uppercase' : 'none',
                  letterSpacing: classic ? '0.08em' : 0,
                  fontSize: classic ? '0.82rem' : '1rem',
                  fontWeight: 700,
                  borderBottom: classic ? '1px solid #333' : undefined,
                }}
              >
                {title}
              </h2>
            )}
            {entries.map((entry, i) => (
              <div key={i} style={{ marginTop: i ? '0.65rem' : 0 }}>
                {entry.map(({ kind, text }, j) => {
                  if (kind === 'name')
                    return (
                      <h1
                        key={j}
                        style={{
                          fontSize: '1.9rem',
                          lineHeight: 1.15,
                          fontWeight: 700,
                          textTransform: classic ? 'uppercase' : 'none',
                          margin: 0,
                        }}
                      >
                        {text}
                      </h1>
                    );
                  if (kind === 'bullet')
                    return (
                      <ul
                        key={j}
                        style={{ listStyle: 'disc', paddingLeft: '1.1rem', margin: '0.15rem 0' }}
                      >
                        <li>{text}</li>
                      </ul>
                    );
                  return (
                    <p
                      key={j}
                      style={{
                        margin: '0.15rem 0',
                        whiteSpace: 'pre-line',
                        fontWeight: kind === 'title' ? 700 : 400,
                        fontSize: kind === 'meta' || kind === 'contact' ? '0.82rem' : undefined,
                      }}
                    >
                      {text}
                    </p>
                  );
                })}
              </div>
            ))}
          </section>
        );
      })}
    </article>
  );
}
