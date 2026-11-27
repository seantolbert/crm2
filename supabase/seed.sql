-- LOCAL DEVELOPMENT / VISUAL-TEST SEED ONLY. Loaded by `supabase db reset` on the local
-- stack; never run against production. Recreates the fictional mock data from
-- "Fieldwork Mobile.dc.html" so screens can be compared with the design artboards.
-- Sign in locally with dev@fieldwork.test / fieldwork-local.

do $$
declare
  v_uid uuid := '0d0d0d0d-0000-4000-8000-000000000001';
  v_today date := (now() at time zone 'America/New_York')::date;
  v_route uuid;
  b_auto uuid := '0d0d0d0d-0000-4000-8000-0000000000b1';
  b_tint uuid := '0d0d0d0d-0000-4000-8000-0000000000b2';
  b_maple uuid := '0d0d0d0d-0000-4000-8000-0000000000b3';
  b_barber uuid := '0d0d0d0d-0000-4000-8000-0000000000b4';
  b_oak uuid := '0d0d0d0d-0000-4000-8000-0000000000b5';
  b_seven uuid := '0d0d0d0d-0000-4000-8000-0000000000b6';
  b_green uuid := '0d0d0d0d-0000-4000-8000-0000000000b7';
  b_cafe uuid := '0d0d0d0d-0000-4000-8000-0000000000b8';
  b_paws uuid := '0d0d0d0d-0000-4000-8000-0000000000b9';
  b_flor uuid := '0d0d0d0d-0000-4000-8000-0000000000ba';
  b_ink uuid := '0d0d0d0d-0000-4000-8000-0000000000bb';
  b_yoga uuid := '0d0d0d0d-0000-4000-8000-0000000000bc';
  d_tint uuid := '0d0d0d0d-0000-4000-8000-0000000000d2';
  c_dana uuid := '0d0d0d0d-0000-4000-8000-0000000000c2';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dev@fieldwork.test',
          extensions.crypt('fieldwork-local', extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text,
          jsonb_build_object('sub', v_uid::text, 'email', 'dev@fieldwork.test', 'email_verified', true),
          'email', now(), now(), now());

  update public.user_settings
  set display_name = 'Jordan R', default_city = 'Falls Church', default_state = 'VA',
      default_deal_value = 4800, default_monthly_value = 150
  where user_id = v_uid;

  insert into public.businesses (id, user_id, name, industry, phone, website, address, city, state, postal_code,
                                 latitude, longitude, source, website_score, website_assessment_status,
                                 website_summary, website_assessed_at, website_issues, improvement_opportunities,
                                 priority, visited_at, last_contacted_at)
  values
    (b_auto, v_uid, 'Broad St Auto Spa', 'Auto detailing', '(703) 555-0110', null, '1047 W Broad St', 'Falls Church', 'VA', '22046',
     38.88395, -77.17790, 'seed', null, 'no_website', null, null, '[]', '[]', 'high', null, null),
    (b_tint, v_uid, 'Tinted Edge Window Film', 'Window tinting', '(703) 555-0121', 'https://tintededge-example.com', '1120 W Broad St', 'Falls Church', 'VA', '22046',
     38.88480, -77.17945, 'seed', 42, 'draft', 'Needs a rebuild', now() - interval '2 days',
     '[{"text":"Not mobile-friendly; text overflows on phones","severity":"critical"},
       {"text":"No online quote or booking form","severity":"critical"},
       {"text":"Homepage loads in ~6s on 4G","severity":"warning"},
       {"text":"No Google Business Profile link","severity":"warning"}]',
     '["Responsive rebuild","Quote request form","Google Business sync","Hosting + care plan"]',
     'high', now() - interval '2 days', now() - interval '2 days'),
    (b_maple, v_uid, 'Maple & Vine Salon', 'Salon', '(703) 555-0132', 'https://maplevine-example.com', '210 N Maple Ave', 'Falls Church', 'VA', '22046',
     38.88690, -77.17240, 'seed', 78, 'completed', 'Solid, needs booking', now() - interval '8 days', '[]', '["Online booking"]',
     'low', now() - interval '7 days', now() - interval '7 days'),
    (b_barber, v_uid, 'Lee Hwy Barber Co.', 'Barbershop', '(703) 555-0143', null, '6631 Lee Hwy', 'Falls Church', 'VA', '22046',
     38.89180, -77.17600, 'seed', null, 'not_audited', null, null, '[]', '[]', 'medium', null, null),
    (b_oak, v_uid, 'Oakridge Builders', 'General contractor', '(703) 555-0154', 'https://oakridge-example.com', '400 S Washington St', 'Falls Church', 'VA', '22046',
     38.87990, -77.17010, 'seed', 55, 'completed', 'Dated, slow', now() - interval '6 days', '[]', '[]',
     'medium', null, now() - interval '1 day'),
    (b_seven, v_uid, 'Seven Corners Auto Repair', 'Auto repair', '(703) 555-0165', 'https://sevencorners-auto-example.com', '6201 Arlington Blvd', 'Falls Church', 'VA', '22044',
     38.87300, -77.15500, 'seed', 61, 'completed', 'OK on desktop only', now() - interval '6 days', '[]', '[]',
     'medium', null, now() - interval '5 days'),
    (b_green, v_uid, 'Greenway Lawn & Landscape', 'Landscaping', '(703) 555-0176', null, '7100 Annandale Rd', 'Falls Church', 'VA', '22042',
     38.86900, -77.18200, 'seed', null, 'no_website', null, null, '[]', '[]', 'high', now() - interval '3 days', now() - interval '3 days'),
    (b_cafe, v_uid, 'Little City Coffee', 'Cafe', '(703) 555-0187', 'https://littlecity-example.com', '105 W Broad St', 'Falls Church', 'VA', '22046',
     38.88240, -77.17150, 'seed', 81, 'completed', 'Good shape', now() - interval '10 days', '[]', '[]', 'low', now() - interval '9 days', now() - interval '9 days'),
    (b_paws, v_uid, 'Paws on Broad', 'Pet grooming', '(703) 555-0198', null, '931 W Broad St', 'Falls Church', 'VA', '22046',
     38.88330, -77.17580, 'seed', null, 'unverified', null, null, '[]', '[]', null, null, null),
    (b_flor, v_uid, 'Florence Tailoring', 'Tailor', '(703) 555-0109', null, '815 W Broad St', 'Falls Church', 'VA', '22046',
     38.88290, -77.17430, 'seed', null, 'unverified', null, null, '[]', '[]', null, null, null),
    (b_ink, v_uid, 'Broad Ink Tattoo', 'Tattoo', '(703) 555-0118', 'https://broadink-example.com', '1205 W Broad St', 'Falls Church', 'VA', '22046',
     38.88560, -77.18120, 'seed', null, 'not_audited', null, null, '[]', '[]', 'medium', null, null),
    (b_yoga, v_uid, 'Cherry Hill Yoga', 'Fitness', '(703) 555-0129', 'https://cherryhillyoga-example.com', '312 Park Ave', 'Falls Church', 'VA', '22046',
     38.88050, -77.17380, 'seed', 70, 'completed', 'Fine, no SEO', now() - interval '12 days', '[]', '[]', 'low', null, null);

  insert into public.contacts (id, user_id, business_id, name, role, email, phone, is_primary)
  values (c_dana, v_uid, b_tint, 'Dana Morales', 'Owner · decision-maker', 'dana@tintededge-example.com', '(703) 555-0122', true),
         (gen_random_uuid(), v_uid, b_maple, 'Rosa Lin', 'Owner', null, null, true);

  -- Deals (stages drive pins and pills). Triggers write stage history.
  insert into public.deals (id, user_id, business_id, title, service_type, stage, one_time_value, monthly_recurring_value, probability, created_at)
  values (d_tint, v_uid, b_tint, 'Website rebuild', 'Website', 'contacted', 4800, 150, 60, now() - interval '9 days');
  insert into public.deals (user_id, business_id, title, service_type, stage, one_time_value, monthly_recurring_value, probability)
  values (v_uid, b_maple, 'Booking site', 'Website', 'demo_scheduled', 3200, 100, 50),
         (v_uid, b_oak, 'Lead-gen site', 'Website', 'qualified', 6400, 150, 40),
         (v_uid, b_seven, 'Mobile refresh', 'Website', 'contacted', 2800, 75, 25),
         (v_uid, b_green, 'First website', 'Website', 'contacted', 3600, 100, 30);
  update public.deals set stage = 'qualified' where id = d_tint;
  update public.deals set stage = 'proposal_sent' where business_id = b_oak;

  -- Tinted Edge activity (1d timeline).
  insert into public.interactions (user_id, business_id, contact_id, deal_id, interaction_type, outcome, notes, occurred_at)
  values
    (v_uid, b_tint, null, d_tint, 'call', 'owner_unavailable', 'Asked for best time; mornings before 11.', now() - interval '6 days'),
    (v_uid, b_tint, c_dana, d_tint, 'email', null, 'Intro + two local tint-shop examples.', now() - interval '4 days'),
    (v_uid, b_tint, c_dana, d_tint, 'walk_in', 'interested', 'Met Dana at the counter. Most leads come by phone; site loses them on mobile.', now() - interval '2 days'),
    (v_uid, b_maple, null, null, 'walk_in', 'interested', 'Demo booked for Friday.', now() - interval '7 days'),
    (v_uid, b_green, null, null, 'walk_in', 'come_back_later', 'Owner out on a job.', now() - interval '3 days'),
    (v_uid, b_seven, null, null, 'call', 'interested', null, now() - interval '5 days'),
    (v_uid, b_oak, null, null, 'email', null, 'Sent proposal PDF.', now() - interval '1 day'),
    (v_uid, b_cafe, null, null, 'walk_in', 'not_interested', 'Happy with current site.', now() - interval '9 days');

  insert into public.tasks (user_id, business_id, deal_id, title, task_type, priority, due_at)
  values (v_uid, b_tint, d_tint, 'Send proposal', 'proposal', 'high', now() + interval '2 days'),
         (v_uid, b_maple, null, 'Demo', 'other', 'medium', now() + interval '4 days'),
         (v_uid, b_seven, null, 'Follow up', 'follow_up', 'medium', now() + interval '3 days'),
         (v_uid, b_green, null, 'Back Monday', 'visit', 'medium', now() - interval '1 day'),
         (v_uid, b_barber, null, 'Visit', 'visit', 'low', now() - interval '2 days'),
         (v_uid, b_auto, null, 'Visit today', 'visit', 'high', now());

  -- Today's route: 12 stops, 4 visited.
  insert into public.routes (id, user_id, name, route_date, status)
  values (gen_random_uuid(), v_uid, 'W Broad St corridor', v_today, 'active')
  returning id into v_route;
  insert into public.route_stops (user_id, route_id, business_id, stop_order, status, visited_at)
  values (v_uid, v_route, b_cafe, 1, 'visited', now() - interval '3 hours'),
         (v_uid, v_route, b_yoga, 2, 'visited', now() - interval '150 minutes'),
         (v_uid, v_route, b_flor, 3, 'visited', now() - interval '2 hours'),
         (v_uid, v_route, b_paws, 4, 'visited', now() - interval '90 minutes'),
         (v_uid, v_route, b_barber, 5, 'pending', null),
         (v_uid, v_route, b_auto, 6, 'pending', null),
         (v_uid, v_route, b_maple, 7, 'pending', null),
         (v_uid, v_route, b_tint, 8, 'pending', null),
         (v_uid, v_route, b_ink, 9, 'pending', null),
         (v_uid, v_route, b_oak, 10, 'pending', null),
         (v_uid, v_route, b_seven, 11, 'pending', null),
         (v_uid, v_route, b_green, 12, 'pending', null);
end;
$$;
