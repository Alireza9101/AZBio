import type { SpeciesId, SpeciesProfile } from './types';

export const EUKARYOTE_PROFILE: SpeciesProfile = {
  id: 'eukaryote',
  nameFa: 'یوکاریوت',
  nameEn: 'Eukaryote',
  chromosomeShape: 'linear',
  originCount: 3,
  genomeLengthBp: 6000,
  defaultSeed: 1404,
  telomere: {
    repeat: 'TTAGGG',
    lengthBp: 300,
    overhangBp: 30,
  },
  telomerase: {
    present: true,
    // قالب RNA تلومراز انسان (TERC): 5'-CUAACCCUAAC-3'
    rnaTemplate: 'CUAACCCUAAC',
  },
  enzymes: {
    initiator: 'پروتئین آغازگر',
    helicase: 'هلیکاز',
    helicaseLoader: 'بارگذارندهٔ هلیکاز',
    ssb: 'RPA',
    primase: 'پریماز / Pol α',
    leadingPolymerase: 'Pol ε',
    laggingPolymerase: 'Pol δ',
    topoisomerase: 'توپوایزومراز',
    primerRemoval: 'حذف پرایمر RNA',
    ligase: 'DNA ligase',
    telomerase: 'تلومراز',
  },
  okazakiFragmentBp: 180,
  primerLengthNt: 10,
  forkSpeedBpPerSec: 42,
  endReplicationLossBp: 70,
};

export const PROKARYOTE_PROFILE: SpeciesProfile = {
  id: 'prokaryote',
  nameFa: 'پروکاریوت',
  nameEn: 'Prokaryote',
  chromosomeShape: 'circular',
  originCount: 1,
  genomeLengthBp: 8000,
  defaultSeed: 209,
  telomere: null,
  telomerase: {
    present: false,
    rnaTemplate: null,
  },
  enzymes: {
    initiator: 'پروتئین آغازگر',
    helicase: 'هلیکاز',
    helicaseLoader: 'بارگذارندهٔ هلیکاز',
    ssb: 'SSB',
    primase: 'پریماز',
    leadingPolymerase: 'DNA polymerase III',
    laggingPolymerase: 'DNA polymerase III',
    topoisomerase: 'توپوایزومراز',
    primerRemoval: 'DNA polymerase I',
    ligase: 'DNA ligase',
    telomerase: 'ندارد (کروموزوم حلقوی)',
  },
  okazakiFragmentBp: 1200,
  primerLengthNt: 12,
  forkSpeedBpPerSec: 58,
  endReplicationLossBp: 0,
};

export const SPECIES_PROFILES: Record<SpeciesId, SpeciesProfile> = {
  eukaryote: EUKARYOTE_PROFILE,
  prokaryote: PROKARYOTE_PROFILE,
};

export const SPECIES_ORDER: readonly SpeciesId[] = ['eukaryote', 'prokaryote'];

export function getProfile(id: SpeciesId): SpeciesProfile {
  return SPECIES_PROFILES[id];
}
