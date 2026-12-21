-- Retire customer-requested redelivery. Initial paid-order delivery remains enabled.
drop function if exists public.request_redelivery(uuid);
drop function if exists public.bot_request_redelivery(uuid,uuid);
