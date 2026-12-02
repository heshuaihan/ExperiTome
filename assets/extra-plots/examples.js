'use strict';
globalThis.ExperiPlotExamples = {
  upset: {name:'UpSet 交集图',fields:{set:'集合名称',id:'条目标识'},title:'Intersections of three sets',
    table:'set,id\nDay 1,P01\nDay 1,P02\nDay 1,P03\nDay 1,P04\nDay 1,P08\nDay 6,P02\nDay 6,P03\nDay 6,P05\nDay 6,P06\nDay 12,P03\nDay 12,P06\nDay 12,P07\nDay 12,P08',
    hint:'每行放一个集合和其中一个 ID。一个条目属于几个集合，就在这几个集合中分别列出。'},
  venn: {name:'双集合韦恩图',fields:{set:'集合名称',id:'条目标识'},title:'Overlap between two studies',
    table:'set,id\nStudy A,P01\nStudy A,P02\nStudy A,P03\nStudy A,P04\nStudy A,P05\nStudy B,P03\nStudy B,P04\nStudy B,P06\nStudy B,P07',
    hint:'输入两个集合的名称和成员 ID。图中分别显示两侧独有数和共有数。'},
  trend: {name:'时间趋势折线图',fields:{series:'系列',time:'数值时间',value:'观测值'},title:'Abundance across adult ages',
    table:'series,time,value\nProtein A,1,1.0\nProtein A,3,1.5\nProtein A,7,1.6\nProtein A,12,1.2\nProtein B,1,1.2\nProtein B,3,1.0\nProtein B,7,0.8\nProtein B,12,0.9',
    hint:'每个系列在每个时间点填一个值。多只动物分别用独立系列名，已汇总的均值另行标明。'},
  composition: {name:'百分比堆叠图',fields:{group:'组别',category:'互斥类别',value:'数量'},title:'Phenotype composition by group',
    table:'group,category,value\nDay 1,Negative,24\nDay 1,Positive,3\nDay 1,Unscored,3\nDay 6,Negative,18\nDay 6,Positive,9\nDay 6,Unscored,3\nDay 12,Negative,12\nDay 12,Positive,12\nDay 12,Unscored,4',
    hint:'每组输入各互斥类别的非负数量。如需展示未判个体，将其列为单独类别。'},
  interval: {name:'效应量区间图',fields:{label:'比较或研究名',estimate:'效应量',low:'区间下限',high:'区间上限'},title:'Effect estimates and intervals',
    table:'label,estimate,low,high\nStudy A,0.56,0.20,0.92\nStudy B,0.28,-0.02,0.58\nStudy C,-0.36,-0.71,-0.01\nStudy D,0.11,-0.29,0.51',
    hint:'输入同一尺度的估计值和已计算的区间。参考线为 0，适用于差值或对数效应量。'},
  ma: {name:'MA 图',fields:{id:'蛋白或基因 ID',mean_log2:'平均 log₂ 丰度',log2fc:'log₂ 倍数变化'},title:'Abundance and fold change',
    table:'id,mean_log2,log2fc\nP01,3.2,-1.7\nP02,3.7,1.2\nP03,4.1,-0.2\nP04,4.6,0.9\nP05,4.8,-0.8\nP06,5.2,0.1\nP07,5.3,1.0\nP08,5.7,-0.5\nP09,6.0,0.4\nP10,6.2,0.2\nP11,6.5,-0.6\nP12,6.9,-0.1\nP13,7.4,0.5\nP14,7.7,0.15\nP15,8.1,-0.2\nP16,8.5,0',
    hint:'每行一个条目，使用上游已计算的平均 log₂ 丰度和 log₂FC。请先统一对数尺度和比较方向。'},
  ranking: {name:'排名棒棒糖图',fields:{label:'条目名',value:'排名数值'},title:'Ranked effects',
    table:'label,value\nProtein A,1.23\nProtein B,-0.85\nProtein C,0.42\nProtein D,0.12\nProtein E,-0.34\nProtein F,0.78',
    hint:'输入条目名和同一尺度的数值。图按带符号的数值排序，保留零和负数。'}
};
