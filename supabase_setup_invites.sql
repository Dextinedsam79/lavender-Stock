-- 1. Create public.profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can view their own profile, and members of the same organization can view each other's profiles
CREATE POLICY "Users can view profiles in their organization"
  ON public.profiles
  FOR SELECT
  USING (
    id = auth.uid() OR
    id IN (
      SELECT user_id FROM public.organization_members
      WHERE org_id IN (
        SELECT org_id FROM public.organization_members WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  USING (id = auth.uid());

-- 2. Create organization_invites table
CREATE TABLE IF NOT EXISTS public.organization_invites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'user' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(org_id, email)
);

-- Enable RLS on invites
ALTER TABLE public.organization_invites ENABLE ROW LEVEL SECURITY;

-- Invites: Admins can manage invites for their organization
CREATE POLICY "Admins can manage organization invites"
  ON public.organization_invites
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE org_id = public.organization_invites.org_id
      AND user_id = auth.uid()
      AND role = 'admin'
    )
  );

-- 3. Update the User Signup Trigger (handle_new_user)
-- Note: This replaces the existing trigger function to handle invites properly.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_invite_record public.organization_invites%ROWTYPE;
  v_org_id UUID;
  v_role TEXT;
  v_org_name TEXT;
BEGIN
  -- Insert into profiles
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.email
  );

  -- Check if there's an invite for this email
  SELECT * INTO v_invite_record
  FROM public.organization_invites
  WHERE email = NEW.email
  LIMIT 1;

  IF FOUND THEN
    -- User was invited, add them to the invited organization
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (v_invite_record.org_id, NEW.id, v_invite_record.role);
    
    -- Delete the invite
    DELETE FROM public.organization_invites WHERE id = v_invite_record.id;
  ELSE
    -- User was not invited. Check if they provided an organization name to create.
    v_org_name := NEW.raw_user_meta_data->>'org_name';
    
    IF v_org_name IS NOT NULL AND v_org_name != '' THEN
      -- Create new organization
      INSERT INTO public.organizations (name)
      VALUES (v_org_name)
      RETURNING id INTO v_org_id;

      -- Add user as admin of new organization
      INSERT INTO public.organization_members (org_id, user_id, role)
      VALUES (v_org_id, NEW.id, 'admin');
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- (Optional) If the trigger isn't created yet, create it. If it is, the REPLACE FUNCTION above was enough.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
