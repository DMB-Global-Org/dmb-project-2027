import type { Locale } from '../../common/locales.js';
import { escapeHtml } from './invitation.js';

export interface RecommenderChangedMailPayload {
  /** To whom: the person who was moved, their new sponsor or their previous one. */
  variant: 'moved' | 'newRecommender' | 'previousRecommender';
  /** The person who was moved (name, or e-mail when they have no name yet). */
  personName: string;
  /**
   * The new sponsor (name, or e-mail when they have no name yet). Empty for
   * `previousRecommender`, who is not told where the person went.
   */
  recommenderName: string;
}

interface Texts {
  subject: string;
  greeting: string;
  moved: (recommender: string) => string;
  newRecommender: (person: string) => string;
  previousRecommender: (person: string) => string;
}

const TEXTS: Record<Locale, Texts> = {
  pl: {
    subject: 'Zmiana rekomendującego w dMb Global Projekt 2027',
    greeting: 'Dzień dobry,',
    moved: (recommender) =>
      `Twoim rekomendującym w aplikacji dMb Global Projekt 2027 jest od teraz: ${recommender}.`,
    newRecommender: (person) =>
      `${person} jest od teraz w Twojej dolnej linii w aplikacji dMb Global Projekt 2027, razem ze swoją dolną linią.`,
    previousRecommender: (person) =>
      `Zmienił się rekomendujący osoby ${person} w aplikacji dMb Global Projekt 2027. Nie jesteś już rekomendującym tej osoby. W razie wątpliwości skontaktuj się ze swoją Platyną.`,
  },
  de: {
    subject: 'Änderung des Sponsors in dMb Global Projekt 2027',
    greeting: 'Guten Tag,',
    moved: (recommender) =>
      `Ihr Sponsor in der Anwendung dMb Global Projekt 2027 ist ab sofort: ${recommender}.`,
    newRecommender: (person) =>
      `${person} gehört ab sofort zu Ihrer Downline in der Anwendung dMb Global Projekt 2027, zusammen mit der eigenen Downline.`,
    previousRecommender: (person) =>
      `Der Sponsor von ${person} in der Anwendung dMb Global Projekt 2027 hat sich geändert. Sie sind nicht mehr Sponsor dieser Person. Bei Fragen wenden Sie sich bitte an Ihren Platin.`,
  },
  en: {
    subject: 'Change of sponsor in dMb Global Project 2027',
    greeting: 'Hello,',
    moved: (recommender) =>
      `Your sponsor in the dMb Global Project 2027 application is now: ${recommender}.`,
    newRecommender: (person) =>
      `${person} is now in your downline in the dMb Global Project 2027 application, together with their own downline.`,
    previousRecommender: (person) =>
      `The sponsor of ${person} in the dMb Global Project 2027 application has changed. You are no longer this person's sponsor. If in doubt, please contact your Platinum.`,
  },
};

export function renderRecommenderChanged(
  payload: RecommenderChangedMailPayload,
  locale: Locale,
) {
  const t = TEXTS[locale];
  const body = {
    moved: () => t.moved(payload.recommenderName),
    newRecommender: () => t.newRecommender(payload.personName),
    previousRecommender: () =>
      t.previousRecommender(payload.personName),
  }[payload.variant]();
  return {
    subject: t.subject,
    text: [t.greeting, '', body].join('\n'),
    html: [`<p>${t.greeting}</p>`, `<p>${escapeHtml(body)}</p>`].join('\n'),
  };
}
