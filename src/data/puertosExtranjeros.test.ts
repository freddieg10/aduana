import { describe, it, expect } from 'vitest';
import { findCountryByCode } from './countries';
import { paisDePuerto } from './puertosExtranjeros';

const pais = (t: string) => findCountryByCode(paisDePuerto(t) ?? '')?.alpha2;

describe('paisDePuerto', () => {
  it('uses the country the box prints', () => {
    expect(['NINGBO, CHINA', 'Leam Chabang Thailand', 'CARTAGENA, COLOMBIA', 'CARTAGENA, SPAIN', 'Valencia, Venezuela', 'MIAMI, FL, USA', 'SAN JUAN PUERTO RICO'].map(pais))
      .toEqual(['CN', 'TH', 'CO', 'ES', 'VE', 'US', 'PR']);
  });

  it('works it out from the port when there is no country', () => {
    expect(['HO CHI MINH CITY', 'MUNDRA', 'JAWAHARLAL NEHRU', 'GENOVA', 'VALENCIA', 'PORT OF SPAIN', 'Port of Shanghai', 'NHAVA SHEVA (JNPT)', 'CAT LAI - HO CHI MINH', 'COLON'].map(pais))
      .toEqual(['VN', 'IN', 'IN', 'IT', 'ES', 'TT', 'CN', 'IN', 'VN', 'PA']);
  });

  it('tells American states from countries', () => {
    expect(['PORT EVERGLADES, FL', 'SAVANNAH, GEORGIA', 'POTI, GEORGIA', 'LONG BEACH, CA', 'SAN ANTONIO, TX', 'SAN ANTONIO', 'HAMBURG, DE', 'SHANGHAI, CN', 'WILMINGTON, NORTH CAROLINA'].map(pais))
      .toEqual(['US', 'US', 'GE', 'US', 'US', 'CL', 'DE', 'CN', 'US']);
  });

  it('says nothing when it is not certain', () => {
    // Two countries have the port; nobody knows it; two countries are named; or it is not a place.
    for (const t of ['CARTAGENA', 'CARTAGENA, CO', 'MANZANILLO', 'MANZANILLO, CO', 'PUERTO DESCONOCIDO', 'ATLANTA, GEORGIA', 'SHANGHAI / BUSAN', 'CHINA / KOREA', '156', '', 'FREIGHT PREPAID', 'CNSHA']) {
      expect(paisDePuerto(t), t).toBeUndefined();
    }
  });
});
