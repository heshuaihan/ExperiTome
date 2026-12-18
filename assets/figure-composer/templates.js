/* SPDX-License-Identifier: MIT · one template catalogue shared by the gallery and editor. */
(() => {
  'use strict';
  const templates = [
    {title:'植物结构与细胞器', domain:'植物学', ids:['arabidopsistopview-271fa295','ev-leaf-stoma','ev-chloroplast-section'], labels:['拟南芥整株','表皮气孔','叶绿体']},
    {title:'B 细胞分化与抗体分泌', domain:'免疫学', sequence:true, ids:['b-cell-1-af22026a','plasmablast-46906704','plasma-cell-a8c63e08','immuneglobuline-igg-blue-5007a9d7'], labels:['B 细胞','浆母细胞','浆细胞','分泌的抗体']},
    {title:'胚胎早期卵裂', domain:'细胞与发育', sequence:true, ids:['2c-embryo-25d361e6','4c-embryo-style1-16f2625b','8c-embryo-9c1ae488','morula-embryo-f8e26c6d'], labels:['二细胞期','四细胞期','八细胞期','桑椹胚']},
    {title:'野外调查与取样', domain:'生态与环境', ids:['ev-field-quadrat','ev-freshwater-sampler','ev-sediment-core'], labels:['样方调查','水样','沉积物柱芯']},
    {title:'分子几何', domain:'分子与化学', ids:['bond-61e1cf38','angle-61b04569','dihedral-e159a543'], labels:['化学键','键角','二面角']},
    {title:'心血管结构', domain:'人体与组织', ids:['human-heart-0eb52101','simple-cardiomyocyte-56ff4c9e','ev-capillary-section'], labels:['心动周期','心肌细胞','毛细血管横切面']},
    {key:'antibody',title:'IgG 的 Fab 与 Fc 片段', domain:'免疫学', layout:'focus',
      ids:['ev-igg-monomer','ev-fab-fragment','ev-fc-fragment'], labels:['IgG 单体','Fab 片段','Fc 片段'],
      notes:['','包含抗原结合位点','可与 Fc 受体结合']},
    {title:'组织中的交换与滤过界面', domain:'人体与组织', layout:'grid',
      ids:['ev-alveolar-sac','ev-villus-section','ev-renal-glomerulus','ev-capillary-section'],
      labels:['肺泡','小肠绒毛','肾小球','毛细血管'], notes:['气体交换','营养物质吸收','血浆滤过','组织液与血液间交换']},
    {key:'plant',title:'水分从根到叶的通路', domain:'植物学', sequence:true,
      ids:['ev-root-hair-cell','ev-xylem-vessel','ev-leaf-stoma'], labels:['根毛吸水','木质部导水','气孔蒸腾']},
    {key:'eco',title:'自然样本中的环境记录', domain:'生态与环境',
      ids:['ev-sediment-core','ev-soil-horizons','ev-tree-ring-core'], labels:['沉积物柱芯','土壤剖面','树木年轮'],
      notes:['对照沉积层序','比较不同土层','辨认年轮序列']},
    {title:'吸光度检测的样品容器', domain:'实验测量', layout:'pair',
      ids:['ev-optical-cuvette','ev-microplate-96'], labels:['比色皿','96 孔板'],
      notes:['光穿过比色皿相对的透光面','读板仪逐孔读取吸光度']},
    {title:'囊泡内腔与包封载荷', domain:'细胞与发育', layout:'pair',
      ids:['ev-lipid-vesicle','ev-vesicle-cargo'], labels:['膜囊泡','包封载荷的囊泡'],
      notes:['脂质双层包围水相内腔','图中标出内腔中的载荷']},
    {key:'fungi',title:'酵母与丝状真菌的形态',domain:'微生物',layout:'pair',
      ids:['ev-yeast-budding','ev-hypha-septum'],labels:['出芽酵母','有隔菌丝'],notes:['芽体与母细胞相连','横隔划分菌丝腔室']},
    {key:'neuron',title:'神经组织的局部结构',domain:'神经科学',
      ids:['ev-dendritic-spine','ev-myelinated-axon','ev-neuron-bouton'],labels:['树突棘','有髓轴突','突触前末梢']},
    {key:'leaf',title:'叶片内的细胞与细胞器',domain:'植物学',
      ids:['ev-leaf-stoma','ev-palisade-leaf','ev-chloroplast-section'],labels:['气孔与保卫细胞','栅栏组织','叶绿体切面']},
    {key:'water',title:'淡水生境调查',domain:'生态与环境',
      ids:['ev-stream-transect','ev-field-quadrat','ev-freshwater-sampler'],labels:['溪流样带','样方','水体采样器']},
  ];
  window.ExperiDrawingPresets=Object.freeze(templates);
})();
