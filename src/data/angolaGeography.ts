import type { ProvinceId } from '../types/pnap';

/**
 * Municípios oficiais das 21 Províncias da República de Angola (RDPA 2024)
 * Usado para seleção estruturada de Naturalidade (Município/Comuna) e Residência Atual.
 */
export const PROVINCE_MUNICIPALITIES: Record<ProvinceId, string[]> = {
  luanda: [
    'Luanda',
    'Belas',
    'Cacuaco',
    'Cazenga',
    'Kilamba Kiaxi',
    'Talatona',
    'Viana',
    'Ingombota',
    'Maianga',
    'Rangel',
    'Samba',
    'Sambizanga',
    'Mussulo',
    'Kilamba',
    'Camama',
    'Mulenvos',
    'Hoji-ya-Henda'
  ],
  icolo_e_bengo: [
    'Catete',
    'Quiçama',
    'Cabiri',
    'Bom Jesus',
    'Calumbo',
    'Sequele',
    'Cabo Ledo'
  ],
  bengo: [
    'Dande (Caxito)',
    'Ambriz',
    'Bula Atumba',
    'Dembos',
    'Nambuangongo',
    'Pango Aluquém'
  ],
  cuanza_norte: [
    'Cazengo (Ndalatando)',
    'Ambaca',
    'Banga',
    'Bolongongo',
    'Cambambe',
    'Golungo Alto',
    'Gonguembo',
    'Lucala',
    'Quiculungo',
    'Samba Cajú',
    'Ngonguembo'
  ],
  cuanza_sul: [
    'Sumbe',
    'Amboim',
    'Cassongue',
    'Cela',
    'Conda',
    'Ebo',
    'Libolo',
    'Mussende',
    'Porto Amboim',
    'Quibala',
    'Quilenda',
    'Seles'
  ],
  malanje: [
    'Malanje',
    'Cacuso',
    'Calandula',
    'Cambundi-Catembo',
    'Cangandala',
    'Caombo',
    'Cuaba Nzogo',
    'Cunda-Dia-Baze',
    'Luquembo',
    'Marimba',
    'Massango',
    'Mucari',
    'Quela',
    'Quirima'
  ],
  uige: [
    'Uíge',
    'Alto Cauale',
    'Ambuíla',
    'Bembe',
    'Buengas',
    'Bungo',
    'Damba',
    'Milunga',
    'Mucaba',
    'Negage',
    'Puri',
    'Quimbele',
    'Quitexe',
    'Sanza Pombo',
    'Songo',
    'Maquela do Zombo'
  ],
  zaire: [
    'Mbanza Kongo',
    'Cuimba',
    'Nóqui',
    'Nzeto',
    'Soyo',
    'Tomboco'
  ],
  cabinda: [
    'Cabinda',
    'Belize',
    'Buco-Zau',
    'Cacongo'
  ],
  lunda_norte: [
    'Chitato (Dundo)',
    'Cambulo',
    'Capenda-Camulemba',
    'Caungula',
    'Cuango',
    'Cuílo',
    'Lubalo',
    'Lucapa',
    'Xá-Muteba',
    'Lóvua'
  ],
  lunda_sul: [
    'Saurimo',
    'Cacolo',
    'Dala',
    'Muconda'
  ],
  benguela: [
    'Benguela',
    'Baía Farta',
    'Balombo',
    'Bocoio',
    'Caimbambo',
    'Catumbela',
    'Chongorói',
    'Cubal',
    'Ganda',
    'Lobito'
  ],
  huambo: [
    'Huambo',
    'Bailundo',
    'Caála',
    'Catchiungo',
    'Chicala-Choloanga',
    'Chinjenje',
    'Ecunha',
    'Londuimbali',
    'Longonjo',
    'Mungo',
    'Ucuma'
  ],
  bie: [
    'Cuito',
    'Andulo',
    'Camacupa',
    'Catabola',
    'Chinguar',
    'Chitembo',
    'Cuemba',
    'Cunhinga',
    'Nharea'
  ],
  moxico: [
    'Luena (Moxico)',
    'Camanongue',
    'Léua',
    'Luchazes',
    'Alto Zambeze'
  ],
  moxico_leste: [
    'Cazombo',
    'Bundas',
    'Cameia',
    'Luacano',
    'Luau'
  ],
  huila: [
    'Lubango',
    'Caconda',
    'Cacula',
    'Caluquembe',
    'Chiange',
    'Chibia',
    'Chicomba',
    'Chipindo',
    'Cuvango',
    'Humpata',
    'Jamba',
    'Matala',
    'Quilengues',
    'Quipungo'
  ],
  namibe: [
    'Moçâmedes',
    'Bibala',
    'Camucuio',
    'Tômbwa',
    'Virei'
  ],
  cunene: [
    'Cuanhama (Ondjiva)',
    'Cahama',
    'Curoca',
    'Cuvelai',
    'Namacunde',
    'Ombadja'
  ],
  cuando: [
    'Mavinga',
    'Cuito Cuanavale',
    'Dirico',
    'Rivungo'
  ],
  cubango: [
    'Menongue',
    'Calai',
    'Cuangar',
    'Cuchi',
    'Nancova'
  ]
};
