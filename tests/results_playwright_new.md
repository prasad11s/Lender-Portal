# Playwright checks: new topic pages (15 Dec 2026)

44 passed, 0 failed.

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
- Pass | one comparison chart
- Pass | page says tract counts are too small to map
- Pass | assistant tool get_area_values reads the first card from data.json
- Pass | glossary has 2 entries for this page
- Pass | assistant answer uses the page data: "Workers in arts, design, entertainment and media (ACS 5-year 2024 (2020 to 2024)): Whole county 2.0%; Syracuse"

## legal-services
- Pass | opens with no console errors 
- Pass | Whole county: card numbers 1.2% | 2,776 | 1.9% | 1.2% = CSV 1.2% | 2,776 | 1.9% | 1.2%
- Pass | Syracuse City: card numbers 0.98% | 615 | 1.9% | 1.2% = CSV 0.98% | 615 | 1.9% | 1.2%
- Pass | Suburbs: card numbers 1.3% | 2,161 | 1.9% | 1.2% = CSV 1.3% | 2,161 | 1.9% | 1.2%
- Pass | no tract map (section hidden)
- Pass | one comparison chart
- Pass | page says tract counts are too small to map
- Pass | assistant tool get_area_values reads the first card from data.json
- Pass | glossary has 2 entries for this page
- Pass | assistant answer uses the page data: "Workers in legal jobs (ACS 5-year 2024 (2020 to 2024)): Whole county 1.2%; Syracuse City 0.98%; Suburbs 1.3%."

## community-impact-stories
- Pass | opens with no console errors
- Pass | 3 story cards

## volunteerism
- Pass | opens with no console errors
- Pass | 2 U.S. cards and the 'No local figures are published' note
