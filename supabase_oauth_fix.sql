-- Updated trigger to support Google OAuth signups perfectly
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_invite_record public.organization_invites%ROWTYPE;
  v_org_id UUID;
  v_org_name TEXT;
  v_full_name TEXT;
BEGIN
  v_full_name := NEW.raw_user_meta_data->>'full_name';
  IF v_full_name IS NULL OR v_full_name = '' THEN
    v_full_name := 'New User';
  END IF;

  -- Insert into public.users
  INSERT INTO public.users (id, full_name, email)
  VALUES (
    NEW.id,
    v_full_name,
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  -- Check if there's an invite for this email
  SELECT * INTO v_invite_record
  FROM public.organization_invites
  WHERE email = NEW.email
  LIMIT 1;

  IF FOUND THEN
    -- User was invited, add them to the invited organization
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (v_invite_record.org_id, NEW.id, v_invite_record.role)
    ON CONFLICT (org_id, user_id) DO NOTHING;
    
    -- Delete the invite
    DELETE FROM public.organization_invites WHERE id = v_invite_record.id;
  ELSE
    -- User was not invited. Check if they provided an organization name to create.
    v_org_name := NEW.raw_user_meta_data->>'org_name';
    
    -- If no org name (e.g. Google OAuth), create a default one
    IF v_org_name IS NULL OR v_org_name = '' THEN
      v_org_name := v_full_name || '''s Organization';
    END IF;
    
    -- Create new organization
    INSERT INTO public.organizations (name)
    VALUES (v_org_name)
    RETURNING id INTO v_org_id;

    -- Add user as admin of new organization
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (v_org_id, NEW.id, 'admin')
    ON CONFLICT (org_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'Error in handle_new_user trigger: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
