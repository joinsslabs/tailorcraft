import type { ResumeData } from '../types';

export function extractApplyEmail(description: string, url?: string): string | null {
  if (url && url.toLowerCase().startsWith('mailto:')) {
    return url.slice(7).split('?')[0].trim();
  }
  const matches = description.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (!matches || matches.length === 0) return null;

  // Prefer recruiting/jobs/careers emails
  const preferred = matches.find((m) =>
    /^(jobs|careers|talent|recruiting|hr|apply|hiring)@/i.test(m)
  );
  return preferred || matches[0];
}

export function buildMailtoHref(
  email: string,
  roleTitle: string,
  company: string,
  resume: ResumeData,
  coverLetter: string
): string {
  const subject = `Application for ${roleTitle}${company ? ` at ${company}` : ''} — ${resume.name}`;
  const body = `${coverLetter}\n\n---\nResume attached.${resume.links.length ? `\nLinks: ${resume.links.join(', ')}` : ''}`;
  return `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export interface AutoFillProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  workAuth: string;
  noticePeriod: string;
  salary: string;
  coverLetter: string;
}

/** `script` comes from the Pro API; the profile is inserted here so it stays in the browser. */
export function buildAutoFillBookmarklet(script: string, profile: AutoFillProfile): string {
  const code = script.replace('__PROFILE__', () => JSON.stringify(profile));
  return `javascript:${encodeURIComponent(code.replace(/\n/g, ''))}`;
}

export function generateGrabJobBookmarklet(): string {
  const code = `(function(){
    var sel=(window.getSelection&&window.getSelection().toString().trim())||'';
    var el=document.querySelector('main,article,[role="main"],.jobs-description,.job-description,#jobDescriptionText')||document.body;
    var text=sel||(el?el.innerText:'');
    var title=(document.title||'').trim();
    var orig='';
    var links=document.querySelectorAll('a[href]');
    for(var i=0;i<links.length;i++){
      var h=links[i].href||'';
      var t=(links[i].innerText||'').toLowerCase();
      if(/greenhouse\\.io|lever\\.co|ashbyhq\\.com|smartrecruiters\\.com|myworkdayjobs\\.com/.test(h)||/apply on company|company site|apply externally/.test(t)){
        orig=h;break;
      }
    }
    var out=(orig?'Original Job Link: '+orig+'\\n':'')+(title?title+'\\n\\n':'')+text.slice(0,8000);
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(out).then(function(){
        alert('TailorCraft: Copied job description'+(orig?' + original apply link':'')+' to clipboard! Paste it into TailorCraft.');
      });
    }else{
      prompt('Copy this job description:',out);
    }
  })();`;
  return `javascript:${encodeURIComponent(code.replace(/\n\s*/g, ''))}`;
}
