// Exact station-name matches from the Government of Telangana GIS water-quality monitoring layer.
// Coordinates and feature names are from the official layer; this file contains no guessed locations.
const officialStations = [
  {
    "station_id": "348",
    "station_name": "Yellamma Cheruvu, Manikonda (V), Rajendra Nagar (M), Rangareddy (D)",
    "latitude": 17.411399999999997,
    "longitude": 78.3749,
    "government_station_code": "5131"
  },
  {
    "station_id": "328",
    "station_name": "TCS Energy Park Lake,Gachibowli(V), Serilingampally (M), Rangareddy (D)",
    "latitude": 17.44712388888889,
    "longitude": 78.35282777777778,
    "government_station_code": "5124"
  },
  {
    "station_id": "250",
    "station_name": "Ramanthapur Pedda Cheruvu, Ramanthapur, Medchal - Malkajgiri District",
    "latitude": 17.40066,
    "longitude": 78.53938,
    "government_station_code": "4692"
  },
  {
    "station_id": "224",
    "station_name": "River Maneru (tributary of Godavari) - Outlet of KTPP Ash pond joining to morancha vagu, Chelpur (V), Ghanpur (Mulugu) (M), , Jayashankar bhupalapalli District",
    "latitude": 18.34055,
    "longitude": 79.8161472222222,
    "government_station_code": "4665"
  },
  {
    "station_id": "223",
    "station_name": "River Godavari - Outlet of ash pond effluents of M/s.NTPC, Ramagundam",
    "latitude": 18.7594444444444,
    "longitude": 79.4291666666666,
    "government_station_code": "3054"
  },
  {
    "station_id": "184",
    "station_name": "Medi Kunta, Guttala begumpet (V), Serlingampally (M), Rangareddy District",
    "latitude": 17.275,
    "longitude": 78.2346,
    "government_station_code": "4671"
  },
  {
    "station_id": "132",
    "station_name": "Hasmathpet lake, Hasmathpet",
    "latitude": 17.472183,
    "longitude": 78.492409,
    "government_station_code": "3073"
  },
  {
    "station_id": "100",
    "station_name": "Chandana cheruvu, Jillelaguda (V), Rangareddy (D)",
    "latitude": 17.335729,
    "longitude": 78.52357,
    "government_station_code": "5133"
  },
  {
    "station_id": "175",
    "station_name": "Malka Cheruvu, Raidurg (V), Serlingampally (M), Rangareddy (D)",
    "latitude": 17.41433888888889,
    "longitude": 78.38798805555557,
    "government_station_code": "5132"
  },
  {
    "station_id": "233",
    "station_name": "Pathi Kunta, Budvel (V), Rajendranagar (M), Rangareddy (D)",
    "latitude": 17.3201171,
    "longitude": 78.3904103,
    "government_station_code": "5130"
  },
  {
    "station_id": "225",
    "station_name": "River Musi - Outlet of Nalla Cheruvu, Peerajadiguda, Rangareddy",
    "latitude": 17.3904055555555,
    "longitude": 78.5792333333333,
    "government_station_code": "4659"
  },
  {
    "station_id": "143",
    "station_name": "Kamuni Cheruvu, Moosapet (V), Kukatpally (M),Medchal- Malkajgiri (D)",
    "latitude": 17.463673,
    "longitude": 78.402151,
    "government_station_code": "5112"
  },
  {
    "station_id": "169",
    "station_name": "Lingam Cheruvu, Suraram (V), Quthubullapur(M), Medchal-Malkajgiri District",
    "latitude": 17.54906,
    "longitude": 78.43285,
    "government_station_code": "4677"
  },
  {
    "station_id": "320",
    "station_name": "Shanthisaravor Pond, Gachibowli (V), Serlingampally (M), Rangareddy (D)",
    "latitude": 17.43705,
    "longitude": 78.35518,
    "government_station_code": "5114"
  },
  {
    "station_id": "161",
    "station_name": "Kummari Kunta, Anmagal (V), Hayathnagar (M), Rangareddy (D)",
    "latitude": 17.322605555555555,
    "longitude": 78.59641666666666,
    "government_station_code": "5127"
  },
  {
    "station_id": "156",
    "station_name": "Kotha Cheruvu (Novatel Lake), Khanamet (V), Serilingampally (M), Rangareddy(D)",
    "latitude": 17.472287499999997,
    "longitude": 78.37121666666665,
    "government_station_code": "5116"
  },
  {
    "station_id": "297",
    "station_name": "River Musi at Valigonda bridge, Nalgonda dist",
    "latitude": 17.3641,
    "longitude": 79.02411,
    "government_station_code": "4658"
  },
  {
    "station_id": "102",
    "station_name": "Chinna Cheruvu, Ramanthapur (V), Uppal (M),Medchal- Malkajgiri (D)",
    "latitude": 17.2359,
    "longitude": 78.3234,
    "government_station_code": "5113"
  },
  {
    "station_id": "248",
    "station_name": "Ramamma Kunta , Gachibowli (V), Sherilingampally(M), Ranga Reddy (D)",
    "latitude": 17.2550704,
    "longitude": 78.215346,
    "government_station_code": "5053"
  },
  {
    "station_id": "327",
    "station_name": "Surram Cheruvu (Palle Cheruvu), Bandlaguda (V), Bandlaguda (new mandal)",
    "latitude": 17.31087,
    "longitude": 78.47011,
    "government_station_code": "4667"
  },
  {
    "station_id": "228",
    "station_name": "Pale Cheruvu, Katedhan (V), Rajendranagar (M), Rangareddy (D)",
    "latitude": 17.327559722222222,
    "longitude": 78.43243638888889,
    "government_station_code": "5121"
  },
  {
    "station_id": "349",
    "station_name": "Yerra Kunta, Shaikpet(V&M), Hyderabad (D)",
    "latitude": 17.2422,
    "longitude": 79.24,
    "government_station_code": "5031"
  },
  {
    "station_id": "318",
    "station_name": "Shahatam Cheruvu, Shaikpet(V&M), Hyderabad (D)",
    "latitude": 17.2338,
    "longitude": 78.2436,
    "government_station_code": "5033"
  },
  {
    "station_id": "204",
    "station_name": "Nagiraddy Kunta(Yapral Cheruvu), Alwal (V&M), Medchal- Malkajgiri(D)",
    "latitude": 17.513598,
    "longitude": 78.542412,
    "government_station_code": "5111"
  },
  {
    "station_id": "249",
    "station_name": "Ramanna cheruvu, Boinpally(V), Tirumalagiri(M), Hyderabad (D)",
    "latitude": 17.288,
    "longitude": 78.3158,
    "government_station_code": "5036"
  },
  {
    "station_id": "123",
    "station_name": "Erra Kunta, Laxmiguda (V), Rajendranagar (M), Rangareddy (D)",
    "latitude": 17.2992228,
    "longitude": 78.4452065,
    "government_station_code": "5129"
  },
  {
    "station_id": "189",
    "station_name": "Mohini Cheruvu, Ramanthapur (V), Uppal(M), Medchal-Malkajgiri (D)",
    "latitude": 17.2349,
    "longitude": 78.314,
    "government_station_code": "5029"
  },
  {
    "station_id": "158",
    "station_name": "Kotha Kunta, Hafeezpet (V), Shaikpet (M), Rangareddy (D)",
    "latitude": 17.48577,
    "longitude": 78.35503,
    "government_station_code": "5118"
  },
  {
    "station_id": "42",
    "station_name": "Bathula Kunta, Anmagal (V), Hayathnagar (M), Rangareddy (D)",
    "latitude": 17.316199722222223,
    "longitude": 78.60113472222221,
    "government_station_code": "5126"
  },
  {
    "station_id": "329",
    "station_name": "Thammidi Kunta, Khanapet (V), Serlingampally (M), Rangareddy (D)",
    "latitude": 17.45909888888889,
    "longitude": 78.38106499999999,
    "government_station_code": "5120"
  },
  {
    "station_id": "182",
    "station_name": "Manthrala cheruvu, Meerpet (V), Rangareddy (D)",
    "latitude": 17.3234,
    "longitude": 78.5212964,
    "government_station_code": "5134"
  },
  {
    "station_id": "292",
    "station_name": "River Musi at Moosarambagh bridge, Hyderabad",
    "latitude": 17.37958,
    "longitude": 78.51705,
    "government_station_code": "4656"
  },
  {
    "station_id": "247",
    "station_name": "Rajmahamad Kunta-Maska Kunta, Izzathnagar (V), Serilingampally (M), Rangareddy (D).",
    "latitude": 17.4873,
    "longitude": 78.36309999999999,
    "government_station_code": "5115"
  },
  {
    "station_id": "142",
    "station_name": "Kaidamma Kunta, Hafeezpet (V), Serilingampally (M), Rangareddy (D)",
    "latitude": 17.491917222222224,
    "longitude": 78.36036527777777,
    "government_station_code": "5119"
  },
  {
    "station_id": "229",
    "station_name": "Palle Cheruvu, Mailardev Pally (V), Rajendranagar (M), Rangareddy (D)",
    "latitude": 17.31196,
    "longitude": 78.45584,
    "government_station_code": "5128"
  }
];

export const verifiedStationCoordinates = new Map(
  officialStations.map((station) => [station.station_name.trim().toLocaleLowerCase(), station])
);
export const stationCoordinateSource = "https://tgrac.telangana.gov.in/arcgis/rest/services/MusiRiver/Musi_Basin_Web_Publication_vector/MapServer/71";