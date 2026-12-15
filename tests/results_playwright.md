# Playwright results
Run: 2026-12-15T22:51:26.865Z

- Card values: 120 of 120 (card x area) match the Power BI checklists
- Tool checks: 276 passed, 0 failed

## Checklist mismatches (3)
- housing: tract 2, Homeowners paying more than 30% of income for housing (%): checklist says 18.4% / plus or minus 8.7 / care no [file: plus or minus 8.8, CV 29.1%, ok]; final CSV and page say 18.4% / probably between 9.6% and 27.3% (survey estimate) / care no
- housing: tract 163, Homeowners paying more than 30% of income for housing (%): checklist says 23.1% / plus or minus 11.8 / care yes [file: plus or minus 12.1, CV 31.9%, use with care]; final CSV and page say 23.1% / probably between 11.0% and 35.2% (survey estimate) / care yes, this figure comes from a small sample
- housing: tract 51, Homeowners paying more than 30% of income for housing (%): checklist says 24.8% / plus or minus 12.2 / care no [file: plus or minus 12.7, CV 31.2%, use with care]; final CSV and page say 24.8% / probably between 12.1% and 37.5% (survey estimate) / care yes, this figure comes from a small sample

## Tool failures (0)

## Notes
- demographics: checklist rows with no card on the page (informational): Median age line (under card 1); people_of_color_pct; age_65plus_pct; disability_pct
- income: checklist rows with no card on the page (informational): median_household_income_usd; hh_income_under25k_pct; hh_income_200k_plus_pct; poverty_all_ages_pct
- housing: checklist rows with no card on the page (informational): Card 2 second line: paying more than half; homeownership_pct; cost_burden_30_pct; median_gross_rent_usd; median_home_value_usd; cost_burden_50_pct
- employment: checklist rows with no card on the page (informational): unemployment_rate_pct; lfpr_16plus_pct; workers_no_vehicle_pct; transit_or_walk_pct; avg_travel_time_min; commute_worked_from_home_pct
- education: checklist rows with no card on the page (informational): no_hs_diploma_25plus_pct; bachelors_or_higher_25plus_pct; median_earnings_B20004005_usd; median_earnings_B20004002_usd; college_enrolled_18_24_pct
- disability: checklist rows with no card on the page (informational): second line: number of people; disability_pct; disability_under18_pct; disability_18_64_pct; disability_65plus_pct
- health-wellness: checklist rows with no card on the page (informational): ---; Uninsured, White (not Hispanic) (%); Uninsured, Black (any ethnicity) (%); Uninsured, Hispanic or Latino (%); SNAP, married-couple families (%); SNAP, single men heading a family (%); SNAP, single women heading a family (%)
- digital-technology: checklist rows with no card on the page (informational): ---; Broadband, households under $20,000 (%); No internet subscription (%); Households without internet
- language: checklist rows with no card on the page (informational): ---; Number who speak another language
- veterans: checklist rows with no card on the page (informational): ---; Veterans out of every 100 adults

## demographics
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 24 compared, 3 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 9 measures (n capped at 10)

## income
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 12 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 4 measures (n capped at 10)

## housing
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 24 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 8 measures (n capped at 10)

## employment
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 18 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 6 measures (n capped at 10)

## education
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 9 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 3 measures (n capped at 10)

## disability
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 9 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 3 measures (n capped at 10)

## health-wellness
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 6 compared, 0 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 2 measures (n capped at 10)

## digital-technology
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 0 compared, 9 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 3 measures (n capped at 10)

## language
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 0 compared, 15 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 5 measures (n capped at 10)

## veterans
- opens, console errors: none
- cards compared against checklist for 3 areas
- get_tract_value vs checklist spot checks: 3 compared, 6 rows skipped (measure not on the map)
- top_bottom checked against rank_eligible/rank_high in the final CSVs for 1 measures (n capped at 10)

## Plain-language page checks
- ok: income card shows 'About N out of every 100 households'
- ok: every share card has an 'About N out of every 100' line
- ok: no card hover says 'plus or minus' or 'margin of error'
- ok: card hover gives a likely range in dollars
- ok: suburbs median card says 'Not published for the suburbs' with the median hover
- ok: map legend title and fifth labels
- ok: care note wording
- ok: map hover has no 'plus or minus'
- ok: Employment shows 'More below: Getting to work' under the top cards
- ok: Employment top row has 2 cards
- ok: Getting to work section shows cards 3 and 4: Workers with no vehicle at home / Workers who take public transit or walk
- Employment group chart buttons: 36 of 36 combinations right (3 areas x 4 sets x 2 measures, plus 12 differ-checks)