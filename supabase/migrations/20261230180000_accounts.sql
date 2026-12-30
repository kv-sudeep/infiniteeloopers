-- One super admin, student logins, and "change your password" on first sign-in.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'student';
ALTER TABLE public.profiles ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Only this email can ever be admin
UPDATE public.profiles SET role = 'pending'
  WHERE role = 'admin' AND lower(coalesce(email, '')) <> 'sudeep.kv.deep@gmail.com';
ALTER TABLE public.profiles ADD CONSTRAINT only_super_admin
  CHECK (role::text <> 'admin' OR lower(coalesce(email, '')) = 'sudeep.kv.deep@gmail.com');

-- ...and gets admin automatically, once the email address is confirmed
CREATE OR REPLACE FUNCTION public.make_super_admin()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'sudeep.kv.deep@gmail.com' AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles SET role = 'admin' WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
-- name starts with "z" so it runs after the trigger that creates the profile
CREATE TRIGGER z_make_super_admin AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.make_super_admin();
UPDATE public.profiles p SET role = 'admin' FROM auth.users u
  WHERE u.id = p.id AND lower(u.email) = 'sudeep.kv.deep@gmail.com' AND u.email_confirmed_at IS NOT NULL;

-- A student login sees exactly what a parent sees: only their own record
CREATE OR REPLACE FUNCTION public.my_role()
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN role::text = 'student' THEN 'parent'::public.app_role ELSE role END
  FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.password_changed()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET must_change_password = false WHERE id = auth.uid();
$$;
