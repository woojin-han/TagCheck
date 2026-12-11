-- =====================================================================
-- 006_cron.sql : 매일 자동으로 가격 쌓기 (005_grants.sql 다음에 실행, 여러 번 실행해도 안전)
-- 먼저 Supabase 대시보드에서 pg_cron 을 켜야 한다:
--   Integrations → Cron → Enable   (또는 Database → Extensions → pg_cron 켜기)
-- 매일 00:05 (한국 시간)에 sim_tick() 이 실행되어, 그날 가격 → 통계 → 관심 상품 알림을 만든다.
-- =====================================================================
create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'tagcheck-daily-tick';
  perform cron.schedule('tagcheck-daily-tick', '5 15 * * *', 'select public.sim_tick();');  -- 15:05 UTC = 00:05 KST
end $$;

-- 확인
--   select jobname, schedule, command, active from cron.job;
--   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
