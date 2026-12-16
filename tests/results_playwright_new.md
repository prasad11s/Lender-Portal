# Playwright checks: new topic pages (15 Dec 2026)

66 passed, 0 failed.

## labor-entrepreneurship
- Pass | opens with no console errors 
- Pass | Whole county: card numbers 8.1% | 59.9% | 13.5% | 18.4% | 73.4% | 33.0% = CSV 8.1% | 59.9% | 13.5% | 18.4% | 73.4% | 33.0%
- Pass | Syracuse City: card numbers 5.8% | 61.5% | 17.2% | 15.3% | 78.7% | 35.0% = CSV 5.8% | 61.5% | 17.2% | 15.3% | 78.7% | 35.0%
- Pass | Suburbs: card numbers 8.9% | 59.3% | 12.0% | 19.5% | 71.4% | 32.3% = CSV 8.9% | 59.3% | 12.0% | 19.5% | 71.4% | 32.3%
- Pass | tract map present with 4 measures
- Pass | Private sector section shows 2 cards and the industry chart
- Pass | section is titled Private sector
- Pass | map defaults to self-employed share
- Pass | self-employed share is not ranked (too few reliable tracts)
- Pass | top 10 and bottom 10 for private_company_share_pct (reliable tracts only: 139)
- Pass | private_company_share_pct: every ranked tract has a reliable figure
- Pass | top 10 and bottom 10 for government_share_pct (reliable tracts only: 100)
- Pass | government_share_pct: every ranked tract has a reliable figure
- Pass | top 10 and bottom 10 for nonprofit_share_pct (reliable tracts only: 82)
- Pass | nonprofit_share_pct: every ranked tract has a reliable figure
- Pass | assistant is told self-employed share cannot be ranked
- Pass | tract 52 self-employed share 4.6% matches CSV
- Pass | assistant tool get_area_values reads the first card from data.json
- Pass | glossary has 6 entries for this page
- Pass | assistant answer uses the page data: "Self-employed workers out of every 100 workers (%) (ACS 5-year 2024 (2020 to 2024)): Whole county 8.1%; Syracu"

## arts-culture
- Pass | opens with no console errors 
- Pass | Whole county: card numbers 2.0% | 4,624 | 3.3% | 2.1% = CSV 2.0% | 4,624 | 3.3% | 2.1%
- Pass | Syracuse City: card numbers 2.2% | 1,377 | 3.3% | 2.1% = CSV 2.2% | 1,377 | 3.3% | 2.1%
- Pass | Suburbs: card numbers 2.0% | 3,247 | 3.3% | 2.1% = CSV 2.0% | 3,247 | 3.3% | 2.1%
- Pass | no tract map (section hidden)
- Pass | two charts (comparison, arts places)
- Pass | page says tract counts are too small to map
- Pass | assistant tool get_area_values reads the first card from data.json
- Pass | glossary has 2 entries for this page
- Pass | assistant answer uses the page data: "Workers in arts, design, entertainment and media (ACS 5-year 2024 (2020 to 2024)): Whole county 2.0%; Syracuse"

## legal-services
- Pass | opens with no console errors 
- Pass | Whole county: card numbers 17.7% | 2.5% | 14.0% | 12.0% | 6.0 miles = CSV 17.7% | 2.5% | 14.0% | 12.0% | 6.0 miles
- Pass | Syracuse City: card numbers 35.8% | 5.3% | 16.8% | 25.7% | 1.8 miles = CSV 35.8% | 5.3% | 16.8% | 25.7% | 1.8 miles
- Pass | Suburbs: card numbers 10.3% | 1.3% | 12.7% | 6.0% | 8.0 miles = CSV 10.3% | 1.3% | 12.7% | 6.0% | 8.0 miles
- Pass | County: disability card 14.0% equals the Disability page figure
- Pass | Syracuse City: disability card 16.8% equals the Disability page figure
- Pass | Suburban: disability card 12.7% equals the Disability page figure
- Pass | tract map present with 5 measures
- Pass | three charts (two income limits, poverty by race, limited English by language)
- Pass | reaching-help section shows the no-vehicle and distance cards
- Pass | map defaults to the likely eligible share
- Pass | ranking only where reliable (eligible yes, disability yes, limited English no)
- Pass | top 10 and bottom 10 only from 72 reliable tracts
- Pass | provider list with 6 links: https://www.lscny.org/, tel:3157036500, https://www.hlalaw.org/, tel:3154228191, https://www.lawhelpny.org/, https://www.lsc.gov/about-lsc/what-legal-aid/how-we-work
- Pass | page carries the 'likely to need or qualify' note
- Pass | cards show one decimal everywhere
- Pass | page order: who may need help, reaching help, map, where to go (kpis > sec2 > mapsec > resources)
- Pass | charts: limits, race, language (no compare chart, no law-office chart)
- Pass | income-limit bars equal the CSV (6 values)
- Pass | race bars equal the CSV (3 groups x city, suburbs, county; no state or U.S. bars)
- Pass | race chart names the 100% line, uses the agreed labels and flags 2 use-with-care bars
- Pass | race chart: new title, minimum caption first, then the 100% vs 125% note
- Pass | language chart: 4 groups, county and city only, bars = share of limited English households (CSV)
- Pass | language chart: new title, interpreter caption, counts, no Suburbs
- Pass | 2 pins inside the map (211,178 | 211,180)
- Pass | map legend has 'Free legal aid office'
- Pass | pin hover shows name and address (Free legal aid officeLegal Services of Central New York221 South Warren Street, )
- Pass | first 4 cards' hover text has the New York and U.S. figures
- Pass | resources list shows both offices with address, phone, unverified notes and the private law office sentence
- Pass | no law-offices-per-10,000 chart
- Pass | data.json has 2 points
- Pass | assistant tool get_area_values reads the first card from data.json
- Pass | glossary has 3 entries for this page
- Pass | assistant answer uses the page data: "People below 125% of the poverty line out of every 100 people (%) (ACS 5-year 2024 (2020 to 2024)): Whole coun"

## volunteerism
- Pass | opens with no console errors
- Pass | 2 U.S. cards and the 'No local figures are published' note
