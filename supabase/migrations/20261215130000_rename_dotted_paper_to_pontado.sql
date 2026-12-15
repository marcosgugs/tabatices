update public.orders
set items = (
  select jsonb_agg(
    case
      when item ->> 'paper' = 'Pontilhado' then jsonb_set(item, '{paper}', '"Pontado"')
      else item
    end
    order by position
  )
  from jsonb_array_elements(items) with ordinality as element(item, position)
)
where items @> '[{"paper": "Pontilhado"}]';
