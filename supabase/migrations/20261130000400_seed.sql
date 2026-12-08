-- Reference data from the SRS. Classification rules are NOT seeded until the WIL Office confirms
-- them; until then only `title` is required for every category.

insert into public.categories (code, name) values
  ('EVT', 'Events and Program Reports'),
  ('SUB', 'Student Works and Student Submissions'),
  ('EVL', 'Evaluations, Rubrics, and Grading System'),
  ('ADM', 'Administrative and Policy Documents'),
  ('ARC', 'Attendance, Registration, and Classlists'),
  ('MED', 'Media, Promotional Assets, and Pubmats'),
  ('FIN', 'Financial and Liquidation Documents'),
  ('TPL', 'Standard Templates');

insert into public.purposes (code, group_name, name) values
  ('A0', 'Internal', 'TEC'),
  ('A1', 'Internal', 'TBI basics'),
  ('A2', 'Internal', 'SpotLab'),
  ('A3', 'Internal', 'LaunchLab'),
  ('A4', 'Internal', 'Others'),
  ('B1', 'University', 'Executive Offices'),
  ('B2', 'University', 'FAO'),
  ('B3', 'University', 'Research Council/Innovation Group'),
  ('B4', 'University', 'Nexus'),
  ('B5', 'University', 'Others'),
  ('C1', 'External', 'Government'),
  ('C2', 'External', 'Industry Partner'),
  ('C3', 'External', 'Others');

insert into public.required_field_rules (category_code, field_name)
select code, 'title' from public.categories;

insert into public.drive_config (id) values (1);
