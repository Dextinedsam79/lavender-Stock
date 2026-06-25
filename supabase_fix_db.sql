-- 1. Ensure organizations table exists
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Ensure users table exists (since the frontend Activity.tsx expects it)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Ensure organization_members table exists
CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(org_id, user_id)
);

-- 4. Ensure organization_invites table exists
CREATE TABLE IF NOT EXISTS public.organization_invites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'user' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(org_id, email)
);

-- 5. Enable RLS and setup basic policies if not already present
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

-- Note: In a production app you'd define strict RLS policies here. 
-- For the MVP to unblock you, we will allow authenticated users to read.
CREATE POLICY "Allow read access to users" ON public.users FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow read access to organizations" ON public.organizations FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow read access to organization_members" ON public.organization_members FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow read access to invites" ON public.organization_invites FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Allow insert invites" ON public.organization_invites FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- 6. Updated Trigger Function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_invite_record public.organization_invites%ROWTYPE;
  v_org_id UUID;
  v_org_name TEXT;
BEGIN
  -- Insert into public.users (which Activity.tsx relies on)
  INSERT INTO public.users (id, full_name, email)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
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
    
    IF v_org_name IS NOT NULL AND v_org_name != '' THEN
      -- Create new organization
      INSERT INTO public.organizations (name)
      VALUES (v_org_name)
      RETURNING id INTO v_org_id;

      -- Add user as admin of new organization
      INSERT INTO public.organization_members (org_id, user_id, role)
      VALUES (v_org_id, NEW.id, 'admin')
      ON CONFLICT (org_id, user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log the error (can be viewed in Supabase Postgres logs)
    RAISE LOG 'Error in handle_new_user trigger: %', SQLERRM;
    RETURN NEW; -- Returning NEW allows the user to still be created in auth.users even if the trigger fails.
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Ensure Trigger is active
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
